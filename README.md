# 🎯 QuizPulse — Real-Time Quiz for 600 Students

A Mentimeter-style quiz app using **Node.js + Socket.io**.  
No login required for students. Works on any phone or laptop browser.

---

## ⚡ How It Works

| Role | URL | What they do |
|------|-----|-------------|
| **Teacher** | `yourapp.railway.app/host` | Build questions, launch quiz, see live results |
| **Student** | `yourapp.railway.app/join` | Scan QR or enter PIN, answer questions |

- Real-time WebSockets (not polling) — instant response updates
- Supports **600+ simultaneous students**
- QR code auto-generated for students to scan
- No accounts, no downloads, no login for students

---

## 🚀 Deploy to Railway (FREE — Recommended)

**Total time: ~5 minutes**

### Step 1 — Create a GitHub repo
1. Go to [github.com](https://github.com) → **New repository**
2. Name it `quizpulse`, make it **Public**
3. Upload all these files (drag & drop the whole folder)

### Step 2 — Deploy on Railway
1. Go to [railway.app](https://railway.app) and sign in with GitHub
2. Click **"New Project"** → **"Deploy from GitHub repo"**
3. Select your `quizpulse` repo
4. Railway auto-detects Node.js and deploys it ✅
5. Click **"Generate Domain"** to get your free URL

### Step 3 — Share with students
1. Open `https://yourapp.railway.app/host`
2. Go to the **📡 Share & QR** tab
3. Project the QR code on screen — students scan it
4. Or share the link: `https://yourapp.railway.app/join`

---

## 🌐 Deploy to Render (FREE Alternative)

1. Go to [render.com](https://render.com) → **New Web Service**
2. Connect your GitHub repo
3. Settings:
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Plan:** Free
4. Click **Deploy** ✅

---

## 💻 Run Locally (School Network / No Internet)

### Requirements
- [Node.js 18+](https://nodejs.org) installed on your laptop

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Find your IP address
#    Windows: ipconfig
#    Mac/Linux: ifconfig or ip addr

# 4. Share with students on the same WiFi:
#    http://YOUR_IP:3000/join
```

Students connect to `http://192.168.x.x:3000/join` on school WiFi.  
You open `http://localhost:3000/host` on your laptop.

---

## 🎓 How to Run a Quiz

### Before class
1. Go to **📚 Question Bank** tab
2. Click **✨ Load Samples** to try with example questions, OR
3. Click **⬆ Bulk Import** and paste your questions in this format:
   ```
   Q: What is the capital of France? | A: London | B: Paris | C: Berlin | D: Madrid | Correct: B | Type: mc
   Q: The Earth is flat. | Correct: False | Type: tf
   Q: Describe the water cycle in your own words. | Type: text
   ```
4. Or load a previously exported `.json` file

### During class
1. Go to **📡 Share & QR** tab → project the QR code
2. Students scan with phone camera → instant join, no login
3. Go to **🚀 Live Session** tab
4. Select a question → set timer → click **🚀 Launch**
5. Watch bar chart fill up in real time as students answer
6. Click **■ Close** to stop accepting answers
7. Move to next question

### After class
1. Go to **📊 Results** tab to see per-question accuracy
2. Click **⬇ Export CSV** to download results for your gradebook

---

## 📁 File Structure

```
quizpulse/
├── server.js              ← Main server (Socket.io + Express)
├── package.json           ← Dependencies
├── railway.toml           ← Railway deployment config
├── Procfile               ← Render deployment config
└── public/
    ├── host/
    │   └── index.html     ← Teacher dashboard
    └── join/
        └── index.html     ← Student page
```

---

## 🔧 Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Port to run on (auto-set by Railway/Render) |

---

## 📊 Capacity

| Metric | Value |
|--------|-------|
| Simultaneous students | 600+ |
| Questions per session | Unlimited |
| Response types | Multiple Choice, True/False, Open Text |
| Session persistence | In-memory (resets on server restart) |

> **Note:** Session data is stored in memory. If the server restarts, the session resets.  
> For persistent storage across restarts, a database like SQLite or MongoDB can be added.

---

## ❓ FAQ

**Q: Do students need an account?**  
No. They just open the URL and enter a name.

**Q: Does it work on phones?**  
Yes. Fully responsive, works on any browser.

**Q: What happens if a student joins late?**  
They see the current active question if one is live, or wait for the next one.

**Q: Can I reuse question sets?**  
Yes — export as JSON from the Question Bank, load it next class.

**Q: Is it free to host?**  
Railway free tier gives you $5/month credit (enough for a quiz app).  
Render free tier is fully free but sleeps after 15min of inactivity.
