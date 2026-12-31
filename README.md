# 💊 PillSync

### AI-Driven Medication Recognition and Personalized Reminder Platform

PillSync is a full-stack MERN application that helps users manage their medications, recognize prescription information using Google Gemini AI, schedule personalized reminders, and track daily medication history.

### LIVE LINK: https://pillsync-anish.vercel.app/

## 🚀 Features

- User registration and login
- Session-based authentication
- AI-powered prescription recognition
- Upload PNG and JPEG prescriptions
- Add, update, and archive medications
- Personalized medication schedules
- Automated email reminders using Brevo
- Daily medication tracking
- Mark medications as taken and undo
- Medication history
- User profile management
- Timezone-based reminders

## 🛠️ Tech Stack

| Technology | Purpose |
|------------|---------|
| React.js | Frontend development |
| Vite | Frontend build tool |
| CSS3 | Styling and responsive design |
| Lucide React | Icons |
| Node.js | Backend runtime |
| Express.js | REST API development |
| MongoDB Atlas | Cloud database |
| Mongoose | Database modeling |
| Google Gemini API | AI prescription recognition |
| Brevo API | Email notifications |
| Express Session | Authentication |
| Connect Mongo | Session storage |
| Zod | Input validation |
| Luxon | Date and timezone management |
| Helmet | HTTP security headers |
| Vercel | Frontend deployment |
| Render | Backend deployment |

## 📁 Project Structure

```text
PillSync/
├── backend/
│   ├── src/
│   │   ├── app.js
│   │   ├── email.js
│   │   ├── models.js
│   │   ├── reminders.js
│   │   ├── scan.js
│   │   └── server.js
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── Home.jsx
│   │   ├── forms.jsx
│   │   ├── home.css
│   │   └── style.css
│   └── index.html
├── .gitignore
├── package.json
├── package-lock.json
├── vercel.json
└── README.md
```

### Live Application

- Frontend: https://pillsync-anish.vercel.app/
- Backend: https://pillsync-api-6fco.onrender.com

## 👨‍💻 Author

**Anish Chakraborty**
