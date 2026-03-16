# Receipt Scanning Setup

Receipt scanning uses **DocTR** (free, open-source OCR). No API keys required.

## Quick Start

1. **Start DocTR API** (Terminal 1):
   ```bash
   cd backend/doctr-main
   source .venv/bin/activate   # or: pip install python-doctr fastapi uvicorn python-multipart
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir api
   ```

2. **Start backend-ai** (Terminal 2):
   ```bash
   cd /path/to/smart-personal-finance
   export DOCTR_API_URL=http://127.0.0.1:8000
   python backend-ai/app.py
   ```

3. Use the Receipt Scanner in the Transactions page.

## Environment Variables

| Variable        | Default                  | Description      |
|-----------------|--------------------------|------------------|
| `DOCTR_API_URL` | `http://127.0.0.1:8000`  | DocTR API base URL |

## DocTR API

DocTR runs as a separate FastAPI service. The backend-ai calls its `/ocr/` endpoint with the receipt image and parses the text into merchant, total, and line items.

To install DocTR in the doctr-main folder:
```bash
cd backend/doctr-main
pip install -e .
pip install fastapi uvicorn python-multipart
```

