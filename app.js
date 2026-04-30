import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-analytics.js";
import { 
    getAuth, 
    onAuthStateChanged, 
    signInAnonymously 
} from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { 
    getFirestore, 
    collection, 
    addDoc, 
    serverTimestamp,
    getDocs,
    query,
    where,
    orderBy
} from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCq3v9Mje90Rh-s02YRGa0lNr4yqwe3dJw",
  authDomain: "studymate-ai-dcde4.firebaseapp.com",
  projectId: "studymate-ai-dcde4",
  storageBucket: "studymate-ai-dcde4.firebasestorage.app",
  messagingSenderId: "40900016617",
  appId: "1:40900016617:web:83261100f01eaa4e95f378",
  measurementId: "G-GSRWJB0FL9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);

// DOM Elements
const inputSection = document.getElementById('inputSection');
const resultsSection = document.getElementById('resultsSection');
const historySection = document.getElementById('historySection');
const settingsSection = document.getElementById('settingsSection');
const userProfileBtn = document.getElementById('userProfileBtn');
const navItems = document.querySelectorAll('.nav-item');

const historyLoading = document.getElementById('historyLoading');
const historyContent = document.getElementById('historyContent');

const studyText = document.getElementById('studyText');
const btnSummary = document.getElementById('btnSummary');
const btnExplanation = document.getElementById('btnExplanation');
const btnExam = document.getElementById('btnExam');

const resultTitle = document.getElementById('resultTitle');
const resultBadge = document.getElementById('resultBadge');
const resultContent = document.getElementById('resultContent');
const loadingIndicator = document.getElementById('loadingIndicator');
const closeResultBtn = document.getElementById('closeResultBtn');
const saveResultBtn = document.getElementById('saveResultBtn');
const modelSelect = document.getElementById('modelSelect');
const languageSelect = document.getElementById('languageSelect');

// State
let currentUser = null;
let currentResult = null;
let currentPromptType = null;

const OPENAI_API_KEY = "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"; 

// --- Authentication ---
// Automatically sign in anonymously so the user can save history without logging in
signInAnonymously(auth).catch((error) => {
    console.error("Error signing in anonymously:", error);
});

onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        userProfileBtn.innerHTML = `<i class="ri-user-smile-line"></i>`;
    } else {
        currentUser = null;
    }
});

userProfileBtn.addEventListener('click', () => {
    // Go to settings
    navItems.forEach(nav => nav.classList.remove('active'));
    document.querySelector('[data-target="settings"]').classList.add('active');
    hideAllSections();
    settingsSection.classList.remove('hidden');
});

function hideAllSections() {
    inputSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    historySection.classList.add('hidden');
    settingsSection.classList.add('hidden');
}

// --- Navigation ---
navItems.forEach(item => {
    item.addEventListener('click', () => {
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
        
        const target = item.dataset.target;
        hideAllSections();

        if (target === 'home') {
            inputSection.classList.remove('hidden');
        } else if (target === 'history') {
            historySection.classList.remove('hidden');
            loadHistory();
        } else {
            settingsSection.classList.remove('hidden');
        }
    });
});

// --- History Logic ---
async function loadHistory() {
    if (!currentUser) return;
    
    historyContent.innerHTML = '';
    historyLoading.classList.remove('hidden');

    try {
        const q = query(
            collection(db, "user_summaries"), 
            where("userId", "==", currentUser.uid),
            orderBy("createdAt", "desc")
        );
        
        const querySnapshot = await getDocs(q);
        historyLoading.classList.add('hidden');

        if (querySnapshot.empty) {
            historyContent.innerHTML = `
                <div class="empty-state">
                    <i class="ri-inbox-line"></i>
                    <p>No notes saved yet.</p>
                </div>
            `;
            return;
        }

        querySnapshot.forEach((doc) => {
            const data = doc.data();
            const date = data.createdAt ? data.createdAt.toDate().toLocaleDateString() : 'Just now';
            const typeLabel = data.resultType === 'summary' ? 'Summary' : 
                              data.resultType === 'explanation' ? 'Explanation' : 'Exam Notes';
            
            // Clean HTML tags from content for preview
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = data.content;
            const plainText = tempDiv.textContent || tempDiv.innerText || "";

            const card = document.createElement('div');
            card.className = 'history-card';
            card.innerHTML = `
                <div class="history-card-header">
                    <span class="history-type">${typeLabel}</span>
                    <span class="history-date">${date}</span>
                </div>
                <div class="history-preview">${plainText}</div>
            `;
            
            // Click to view full
            card.addEventListener('click', () => {
                hideAllSections();
                resultsSection.classList.remove('hidden');
                resultTitle.innerText = typeLabel + " (Archived)";
                resultContent.innerHTML = data.content;
                saveResultBtn.classList.add('hidden');
            });

            historyContent.appendChild(card);
        });
    } catch (error) {
        console.error("Error loading history:", error);
        historyLoading.classList.add('hidden');
        historyContent.innerHTML = `<p style="color:#ef4444;">Failed to load history. Needs composite index if ordering by createdAt. For MVP, we catch it here. Check console.</p>`;
    }
}

// --- AI Features ---
async function callOpenAI(prompt, systemMessage) {
    if (!OPENAI_API_KEY || OPENAI_API_KEY === "YOUR_OPENAI_API_KEY_HERE") {
        throw new Error("Please add your OpenAI API key in app.js");
    }

    const selectedModel = modelSelect ? modelSelect.value : "gpt-3.5-turbo";
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${OPENAI_API_KEY}`
        },
        body: JSON.stringify({
            model: selectedModel,
            messages: [
                { role: "system", content: systemMessage },
                { role: "user", content: prompt }
            ],
            temperature: 0.7
        })
    });

    if (!response.ok) {
        throw new Error(`OpenAI Error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

async function processText(type) {
    const text = studyText.value.trim();
    if (!text) {
        alert("Please paste some text first.");
        return;
    }

    currentPromptType = type;
    
    // UI Updates
    hideAllSections();
    resultsSection.classList.remove('hidden');
    resultContent.innerHTML = '';
    loadingIndicator.classList.remove('hidden');
    saveResultBtn.classList.add('hidden');

    let systemMsg = "";
    let userPrompt = text;

    const lang = languageSelect ? languageSelect.value : 'banglish';
    const langInstruction = lang === 'bangla' ? 'Respond entirely in Bengali (Bangla).' :
                            lang === 'english' ? 'Respond entirely in English.' :
                            'Use an easy mix of Bengali and English (Banglish).';

    switch (type) {
        case 'summary':
            resultTitle.innerText = "Smart Summary";
            if (resultBadge) resultBadge.innerText = "Summary";
            systemMsg = `You are a helpful study assistant. ${langInstruction} Summarize the user's text in 5-10 lines using clear bullet points.`;
            break;
        case 'explanation':
            resultTitle.innerText = "Simple Explanation";
            if (resultBadge) resultBadge.innerText = "Explanation";
            systemMsg = `You are an expert tutor. ${langInstruction} Explain the following text in simple terms, breaking down technical words.`;
            break;
        case 'exam':
            resultTitle.innerText = "Exam Mode";
            if (resultBadge) resultBadge.innerText = "Exam Notes";
            systemMsg = `You are a teacher. ${langInstruction} Based on the text, generate 3-5 important questions and a concise 1-page revision note.`;
            break;
    }

    try {
        const result = await callOpenAI(userPrompt, systemMsg);
        // Convert basic markdown to HTML
        const formattedResult = result.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        resultContent.innerHTML = formattedResult;
        currentResult = result;
        saveResultBtn.classList.remove('hidden');
    } catch (error) {
        resultContent.innerHTML = `<p style="color: #ef4444;">Error: ${error.message}</p>`;
    } finally {
        loadingIndicator.classList.add('hidden');
    }
}

btnSummary.addEventListener('click', () => processText('summary'));
btnExplanation.addEventListener('click', () => processText('explanation'));
btnExam.addEventListener('click', () => processText('exam'));

// --- Results Actions ---
closeResultBtn.addEventListener('click', () => {
    hideAllSections();
    inputSection.classList.remove('hidden');
});

saveResultBtn.addEventListener('click', async () => {
    if (!currentUser || !currentResult) return;
    
    try {
        saveResultBtn.disabled = true;
        saveResultBtn.innerHTML = '<i class="ri-loader-4-line spin"></i> Saving...';
        
        await addDoc(collection(db, "user_summaries"), {
            userId: currentUser.uid,
            originalText: studyText.value,
            resultType: currentPromptType,
            content: currentResult,
            createdAt: serverTimestamp()
        });
        
        saveResultBtn.innerHTML = '<i class="ri-check-line"></i> Saved!';
        setTimeout(() => {
            saveResultBtn.innerHTML = '<i class="ri-save-line"></i> Save Note';
            saveResultBtn.disabled = false;
        }, 2000);
    } catch (error) {
        console.error("Error saving document: ", error);
        alert("Failed to save note.");
        saveResultBtn.innerHTML = '<i class="ri-save-line"></i> Save Note';
        saveResultBtn.disabled = false;
    }
});
