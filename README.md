# RentRakshak

<p align="center">
  <img src="https://img.shields.io/badge/Deployment-Vercel-black?style=for-the-badge&logo=vercel" alt="Vercel">
  <img src="https://img.shields.io/badge/AI_Engine-Gemini_2.5_Flash-blue?style=for-the-badge&logo=googlegemini" alt="Gemini">
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License">
</p>

### **AI-Powered Rental Agreement Fairness Analyzer**

RentRakshak is a web-based tool designed to instantly check the legal and financial fairness of rental agreements in India. By translating complex legal jargon into plain language and clear metrics, it balances the scales between landlords and tenants. It helps renters spot hidden risks and negotiate fairer terms before signing.

---

## 🎯 The Problem

* **Complex Legal Language:** Landlords and brokers often use heavily biased legal terms that hide unfair clauses deep within long paragraphs.
* **High Tenant Vulnerability:** Millions of migrant students and urban renters sign rental contracts completely blind under intense moving-day time pressures.
* **Expensive Legal Help:** Professional legal reviews cost between ₹2,000 to ₹5,000, which is too expensive for an average student or short-term renter.

---

## 💡 The Solution

RentRakshak offers an automated, completely free way to read and audit lease contracts instantly. Renters simply upload or snap a photo of their physical agreement. The app extracts the text, reviews it against India's **Model Tenancy Act (MTA), 2021**, generates a fairness score, flags hidden risks, and provides a ready-to-send negotiation message.

---

## 🚀 Project Highlights

* ⚡ **Results in seconds** – Instantly parses unstructured agreement text and outputs parsed metrics under 5 seconds.
* 🤖 **Powered by Google Gemini AI** – Leverages the gemini-2.5-flash model for high-performance vision text parsing.
* 📱 **Mobile-first experience** – Built with a full-width tap-friendly dropzone optimized for smartphone photography.
* 🔒 **Secure serverless architecture** – Complete API credential protection via decoupled backend proxies.
* ⚖️ **Based on India's Model Tenancy Act (MTA)** – Grounded directly in actual statutory frameworks to eliminate hallucinations.

---

## ⚡ Key Features

* **AI Agreement Review:** Reads scanned or photographed contracts and checks them directly against actual Indian rental guidelines.
* **Fairness Score (0–100):** Instantly calculates an overall rating of the lease using a rules engine to ensure consistent and fair scoring.
* **Risk Flag Alerts:** Categorizes hidden liabilities into clear alerts (High, Medium, Info) for deposit caps, short notice windows, and structural repair costs.
* **Negotiation Text Generator:** Creates a polite, authoritative message at the click of a button that tenants can copy-paste to ask for fairer terms.
* **Mobile-First Experience:** Built with a simple, tap-friendly design so users can snap photos and get results right from their smartphone while in a broker's office.
* **Privacy-First Architecture:** No signup, accounts, or email required. Uploaded documents are processed temporarily in memory and are cleared instantly.

---

## 🔄 How It Works       
📸 Upload Agreement ➔ 🤖 AI Text Extraction ➔ 📊 Fairness Score (0-100) ➔ 🚩 Risk Flags ➔ 💬 Negotiation Script


## 🛠️ Tech Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend UI** | Vanilla HTML5 / CSS3 / JavaScript | Lightweight interface with fast class-toggle page transitions. |
| **Styling** | Custom Vanilla CSS3 | Custom responsive layouts with polished glassmorphic styling optimized for mobile viewports. |
| **Backend API** | Node.js / Vercel Serverless | Secure backend proxy that isolates and protects private AI credentials. |
| **AI Engine** | Google Gemini 2.5 Flash | Processes images, extracts text data, and returns clean structured information. |

---
## 🔑 Environment Variables

RentRakshak uses server-side environment variables to securely manage API credentials.

| Variable         | Description                                                        |
| ---------------- | ------------------------------------------------------------------ |
| `GEMINI_API_KEY` | Google Gemini API key used for document analysis and AI processing |

> **Security Note:** API keys are stored securely in Vercel Environment Variables and are never exposed to the client-side browser.

---

## 🚀 Run Locally

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/Daksh-Garg007/RentRakshak.git
cd RentRakshak
npm install
```

### 2️⃣ Configure Environment Variables

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
```

### 3️⃣ Start the Development Server

```bash
npm run dev
```

The application will be available on your local development server.

---

## 🗺️ Future Roadmap

* 📄 **Multi-Page PDF Support** — Analyze complete rental agreements spanning multiple pages.
* 💬 **WhatsApp Integration** — Submit agreements and receive analysis directly through WhatsApp.
* 🌐 **Multilingual Support** — Integrate Bhashini API for regional language contract analysis.
* ⚖️ **State-Specific Compliance Engine** — Support state-wise rental regulations and local bylaws.
* 📈 **Expanded Legal Document Analysis** — Extend the platform to analyze other consumer agreements and contracts.

---

## ⚖️ Why RentRakshak?

RentRakshak helps tenants make informed decisions before signing rental agreements. By transforming complex legal documents into clear, actionable insights, it promotes transparency, protects renters from unfair clauses, and makes legal awareness accessible to everyone.
