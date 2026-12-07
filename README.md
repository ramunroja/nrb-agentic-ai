# NRB Agentic AI Platform — Day 1

Day 1 starter: Angular chat UI + Node.js/TypeScript API + local Ollama model.

## Requirements

- Windows 10/11 and PowerShell
- Node.js 20.19+ (or a compatible supported Node release)
- Angular CLI 21
- Ollama
- Model: `llama3.2:1b`

## 1. Install and start Ollama

Install from https://ollama.com/download, then:

```powershell
ollama pull llama3.2:1b
ollama run llama3.2:1b
```

Exit the interactive model with `/bye`. Ollama should remain running in the background.

## 2. Start backend

Open PowerShell:

```powershell
cd C:\workspace\demo\nrb-agentic-ai-day1\backend
Copy-Item .env.example .env
npm install
npm run dev
```

Backend: http://localhost:5000

Test:

```powershell
Invoke-RestMethod http://localhost:5000/health
Invoke-RestMethod http://localhost:5000/api/ai/status
```

## 3. Create Angular 21 frontend

Open a second PowerShell window in the extracted project root:

```powershell
cd C:\workspace\demo\nrb-agentic-ai-day1
ng new frontend --standalone --routing=false --style=css --skip-git
```

When Angular asks about overwriting files, choose to keep the generated Angular workspace files. Then copy the provided files from `frontend\src\app` and `frontend\src` into the generated Angular project's matching folders, replacing matching app files.

Alternatively, create the Angular app in a separate temporary folder and copy the provided `src` files into it.

Install no extra frontend packages. The project uses Angular's built-in HttpClient and FormsModule.

Run:

```powershell
cd frontend
npm install
ng serve
```

Open http://localhost:4200

## 4. Test chat API directly

```powershell
$body = @{ message = "Explain Agentic AI in simple terms." } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:5000/api/chat" -Method Post -ContentType "application/json" -Body $body
```

## API endpoints

- `GET /health`
- `GET /api/ai/status`
- `POST /api/chat` with `{ "message": "..." }`

## Notes

- Keep Ollama and the backend running while using the Angular UI.
- This is a Day 1 learning starter, not yet a production-secured service.
- PostgreSQL, authentication, agent orchestration, memory, tools, and audit logs are introduced in later milestones.
