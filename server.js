const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// קבצי front-end
app.use(express.static(path.join(__dirname, 'public')));

// קובץ לשמירת ההיסטוריה
const HISTORY_FILE = path.join(__dirname, 'history.json');

// מערך לשמירת היסטוריה מקומית
let localHistory = [];

// מערך להתרעות בזמן אמת
let liveAlerts = [];

// טען היסטוריה מהקובץ
function loadHistoryFromFile() {
    if (fs.existsSync(HISTORY_FILE)) {
        try {
            const data = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
            localHistory = Array.isArray(data) ? data : [];
            console.log("Loaded local history:", localHistory.length, "alerts");
        } catch (err) {
            console.error("Failed to parse history file:", err);
            localHistory = [];
        }
    } else {
        localHistory = [];
    }
}

// שמירה לקובץ
function saveHistoryToFile() {
    try {
        fs.writeFileSync(HISTORY_FILE, JSON.stringify(localHistory, null, 2));
    } catch (err) {
        console.error("Failed to save history file:", err);
    }
}

// קריאה ראשונית
loadHistoryFromFile();

// ==========================
// פונקציה לעדכון היסטוריה
// ==========================
async function updateHistory() {
    try {
        const response = await fetch("https://www.oref.org.il/warningMessages/alert/History/AlertsHistory.json");
        const data = await response.json();
        const now = Date.now();

        if (Array.isArray(data)) {
            let added = 0;
            data.forEach(alert => {
                const exists = localHistory.find(a =>
                    a.alertDate === alert.alertDate &&
                    a.data === alert.data &&
                    a.title === alert.title
                );
                if (!exists) {
                    localHistory.push({...alert, timestamp: now});
                    added++;
                }
            });

            // שמירה של עד 24 שעות
            const cutoff = Date.now() - 24*60*60*1000;
            localHistory = localHistory.filter(a => a.timestamp >= cutoff);

            if (added > 0) saveHistoryToFile();
        }
    } catch(err) {
        console.error("Failed to update history:", err);
    }
}

// ==========================
// פונקציה לעדכון התרעות בזמן אמת
// ==========================
async function updateLiveAlerts() {
    try {
        const response = await fetch("https://www.oref.org.il/warningMessages/alert/Alerts.json");
        const data = await response.json();
        const now = Date.now();

        if (data.alerts && Array.isArray(data.alerts)) {
            liveAlerts = data.alerts.map(alert => ({
                data: alert.AreaDesc,
                title: alert.Message,
                alertDate: alert.EventTime,
                timestamp: now
            }));
        }
    } catch(err) {
        console.error("Failed to update live alerts:", err);
        liveAlerts = [];
    }
}

// ==========================
// עדכון כל חצי שנייה
// ==========================
setInterval(updateHistory, 500);      // היסטוריה
setInterval(updateLiveAlerts, 500);   // התרעות בזמן אמת

updateHistory();      // קריאה ראשונית
updateLiveAlerts();   // קריאה ראשונית

// ==========================
// נתיבים לשרת
// ==========================

// היסטוריה
app.get('/history', (req, res) => {
    const history = localHistory
        .sort((a,b) => b.timestamp - a.timestamp)
        .map(({timestamp, ...rest}) => rest);
    res.json(history);
});

// התרעות בזמן אמת
app.get('/alerts', (req, res) => {
    res.json({alerts: liveAlerts});
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));