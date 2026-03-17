const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  transports: ['websocket', 'polling']
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ════════════════════════════════════════════
//  IN-MEMORY STATE
// ════════════════════════════════════════════
let session = {
  pin: generatePin(),
  questions: [],
  activeIndex: null,       // which question is live
  activeQuestion: null,
  status: 'waiting',       // waiting | active | closed
  launchedAt: null,
  duration: 60,
  responses: {},           // qId -> { studentId -> {name, answer, text, at} }
  results: {},             // qId -> summary cached
  participants: {}         // socketId -> { name, id, joinedAt }
};

function generatePin() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// ════════════════════════════════════════════
//  REST ENDPOINTS
// ════════════════════════════════════════════

// QR code for join URL
app.get('/api/qr', async (req, res) => {
  try {
    const host = req.headers.host;
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const joinUrl = `${protocol}://${host}/join?pin=${session.pin}`;
    const qr = await QRCode.toDataURL(joinUrl, {
      width: 300,
      margin: 2,
      color: { dark: '#6c63ff', light: '#ffffff' }
    });
    res.json({ qr, url: joinUrl, pin: session.pin });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Get session state (for host dashboard reload)
app.get('/api/session', (req, res) => {
  res.json({
    pin: session.pin,
    status: session.status,
    activeIndex: session.activeIndex,
    activeQuestion: session.activeQuestion,
    questionCount: session.questions.length,
    participantCount: Object.keys(session.participants).length,
    results: session.results
  });
});

// Save questions from host
app.post('/api/questions', (req, res) => {
  session.questions = req.body.questions || [];
  io.to('hosts').emit('questions_updated', { questions: session.questions });
  res.json({ ok: true, count: session.questions.length });
});

// Get questions
app.get('/api/questions', (req, res) => {
  res.json({ questions: session.questions });
});

// Reset session (new PIN)
app.post('/api/reset', (req, res) => {
  session.pin = generatePin();
  session.activeIndex = null;
  session.activeQuestion = null;
  session.status = 'waiting';
  session.launchedAt = null;
  session.responses = {};
  session.results = {};
  session.participants = {};
  io.emit('session_reset', { pin: session.pin });
  res.json({ pin: session.pin });
});

// Get responses for a question
app.get('/api/responses/:qId', (req, res) => {
  const r = session.responses[req.params.qId] || {};
  res.json({ responses: r, count: Object.keys(r).length });
});

// Serve pages
app.get('/host', (req, res) => res.sendFile(path.join(__dirname, 'public/host/index.html')));
app.get('/join', (req, res) => res.sendFile(path.join(__dirname, 'public/join/index.html')));
app.get('/', (req, res) => res.redirect('/host'));

// ════════════════════════════════════════════
//  SOCKET.IO REAL-TIME ENGINE
// ════════════════════════════════════════════
io.on('connection', (socket) => {

  // ── HOST connects ──
  socket.on('host_connect', () => {
    socket.join('hosts');
    socket.emit('session_state', {
      pin: session.pin,
      questions: session.questions,
      status: session.status,
      activeIndex: session.activeIndex,
      activeQuestion: session.activeQuestion,
      participantCount: Object.keys(session.participants).length,
      results: session.results
    });
    console.log(`[HOST] connected`);
  });

  // ── HOST: save questions ──
  socket.on('save_questions', ({ questions }) => {
    session.questions = questions;
    console.log(`[HOST] saved ${questions.length} questions`);
  });

  // ── HOST: launch question ──
  socket.on('launch_question', ({ index, duration }) => {
    if (index < 0 || index >= session.questions.length) return;
    const q = session.questions[index];
    session.activeIndex = index;
    session.activeQuestion = q;
    session.status = 'active';
    session.launchedAt = Date.now();
    session.duration = duration || 60;

    // Init response bucket
    if (!session.responses[q.id]) session.responses[q.id] = {};

    // Broadcast to all students
    io.to('students').emit('question_launched', {
      question: q,
      launchedAt: session.launchedAt,
      duration: session.duration
    });

    // Confirm to host
    socket.emit('launch_confirmed', { index, question: q });
    console.log(`[HOST] launched Q${index + 1}: ${q.text.substring(0, 40)}`);
  });

  // ── HOST: stop/close question ──
  socket.on('stop_question', () => {
    session.status = 'closed';
    const q = session.activeQuestion;
    if (q) {
      const resp = session.responses[q.id] || {};
      const summary = buildSummary(q, resp);
      session.results[q.id] = summary;
      io.to('students').emit('question_closed', { correctAnswer: q.correct, correctText: getCorrectText(q) });
      socket.emit('stop_confirmed', { summary });
    }
    console.log(`[HOST] closed question`);
  });

  // ── HOST: get live results ──
  socket.on('get_results', ({ qId }) => {
    const q = session.questions.find(x => x.id == qId);
    if (!q) return;
    const resp = session.responses[qId] || {};
    const summary = buildSummary(q, resp);
    socket.emit('live_results', { qId, summary, participantCount: Object.keys(session.participants).length });
  });

  // ── STUDENT: join ──
  socket.on('student_join', ({ pin, name }) => {
    if (pin !== session.pin) {
      socket.emit('join_error', { message: 'Invalid PIN. Please check and try again.' });
      return;
    }
    const studentId = 'stu_' + socket.id.substring(0, 8);
    session.participants[socket.id] = { name, id: studentId, joinedAt: Date.now() };
    socket.join('students');
    socket.data.studentId = studentId;
    socket.data.name = name;

    const count = Object.keys(session.participants).length;
    // Tell student they're in
    socket.emit('join_success', {
      name,
      studentId,
      participantCount: count,
      // If a question is already active, send it
      activeQuestion: session.status === 'active' ? session.activeQuestion : null,
      launchedAt: session.launchedAt,
      duration: session.duration
    });

    // Update all hosts with new count
    io.to('hosts').emit('participant_update', { count, name, studentId });
    console.log(`[STUDENT] ${name} joined (total: ${count})`);
  });

  // ── STUDENT: submit answer ──
  socket.on('submit_answer', ({ qId, answer, text }) => {
    const q = session.activeQuestion;
    if (!q || q.id != qId || session.status !== 'active') return;

    const studentId = socket.data.studentId;
    const name = socket.data.name;
    if (!studentId) return;

    // Store response (one per student)
    if (!session.responses[qId]) session.responses[qId] = {};
    if (session.responses[qId][studentId]) return; // already answered

    session.responses[qId][studentId] = {
      name, answer, text,
      at: Date.now(),
      correct: q.type !== 'text' ? answer === q.correct : null
    };

    // Ack to student
    const isCorrect = q.type !== 'text' ? answer === q.correct : null;
    socket.emit('answer_acked', { correct: isCorrect, correctAnswer: q.correct });

    // Push live update to hosts
    const resp = session.responses[qId];
    const summary = buildSummary(q, resp);
    session.results[qId] = summary;
    io.to('hosts').emit('live_results', {
      qId,
      summary,
      participantCount: Object.keys(session.participants).length,
      lastResponder: name
    });

    console.log(`[ANSWER] ${name} → Q${session.activeIndex + 1} answer:${answer}`);
  });

  // ── Disconnect ──
  socket.on('disconnect', () => {
    if (session.participants[socket.id]) {
      const name = session.participants[socket.id].name;
      delete session.participants[socket.id];
      const count = Object.keys(session.participants).length;
      io.to('hosts').emit('participant_update', { count });
      console.log(`[LEFT] ${name} (total: ${count})`);
    }
  });
});

// ════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════
function buildSummary(q, responses) {
  const total = Object.keys(responses).length;
  if (q.type === 'text') {
    return {
      type: 'text',
      total,
      texts: Object.values(responses).slice(-20).map(r => ({ name: r.name, text: r.text }))
    };
  }
  const opts = q.type === 'tf' ? ['True', 'False'] : q.options;
  const counts = opts.map((_, i) => Object.values(responses).filter(r => r.answer === i).length);
  const correct = counts[q.correct] || 0;
  return {
    type: q.type,
    total,
    counts,
    correct,
    accuracy: total > 0 ? Math.round(correct / total * 100) : 0,
    options: opts,
    correctIndex: q.correct
  };
}

function getCorrectText(q) {
  if (q.type === 'mc') return q.options[q.correct];
  if (q.type === 'tf') return q.correct === 0 ? 'True' : 'False';
  return null;
}

// ════════════════════════════════════════════
//  START
// ════════════════════════════════════════════
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🚀 QuizPulse running on port ${PORT}`);
  console.log(`   Host dashboard: http://localhost:${PORT}/host`);
  console.log(`   Students join:  http://localhost:${PORT}/join`);
  console.log(`   Session PIN:    ${session.pin}\n`);
});
