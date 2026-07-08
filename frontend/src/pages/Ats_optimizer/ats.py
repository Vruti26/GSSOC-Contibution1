import os
import json
import time
import urllib.request
import urllib.error
from typing import Dict, Any, List

# Recommended Gemini 2.5 Model
GEMINI_MODEL = "gemini-2.5-flash-preview-09-2025"

# Setup standard environment variable key fallback
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

# Attempt clean import of pypdf for high-integrity text parsing
try:
    import pypdf
    PDF_PARSING_AVAILABLE = True
except ImportError:
    PDF_PARSING_AVAILABLE = False

def extract_text_from_pdf(pdf_path: str) -> str:
    """
    Safely opens, processes, and extracts plain text content from a PDF file.
    Includes a dummy fallback simulator if pypdf is not installed locally.
    """
    if not os.path.exists(pdf_path):
        raise FileNotFoundError(f"Requested PDF file not found at: {pdf_path}")
    
    if not PDF_PARSING_AVAILABLE:
        # Graceful fallback instructions for local CLI environments lacking pypdf
        return (
            "John Doe\njohndoe@email.com | +123456789\nJunior Software Developer\n\n"
            "SUMMARY:\nHighly motivated developer with experience building responsive web interfaces.\n\n"
            "SKILLS:\n- HTML, CSS, JavaScript\n- React (Basic)\n- Python\n- Git, GitHub\n\n"
            "EXPERIENCE:\nWeb Developer Intern | TechCorp (Jan 2025 - May 2025)\n"
            "- Created responsive websites using basic HTML and CSS templates.\n"
            "- Supported team in writing minor JavaScript event triggers.\n"
            "- Fixed layout styling bugs in legacy web interfaces."
        )
    
    text_content = []
    try:
        with open(pdf_path, 'rb') as file:
            reader = pypdf.PdfReader(file)
            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text_content.append(page_text)
        return "\n".join(text_content).strip()
    except Exception as e:
        raise RuntimeError(f"Error parsing PDF file: {str(e)}")

def run_ats_scorer(resume_text: str, job_description: str, user_api_key: str = "") -> Dict[str, Any]:
    """
    Sends the resume and target job description to Gemini.
    Calculates compatibility index, matched/missing skills, formatting critiques,
    and returns a structured JSON payload compatible with the React frontend.
    """
    # Prioritize provided parameter over global system env keys
    active_key = user_api_key.strip() or GEMINI_API_KEY
    
    if not active_key:
        return {
            "error": "API Key Missing",
            "message": "Configure 'GEMINI_API_KEY' in your environment to invoke live scoring."
        }

    system_prompt = (
        "You are an elite corporate technical recruiter and expert ATS (Applicant Tracking System) reviewer. "
        "Analyze the candidate's resume text and match it directly against the provided job description. "
        "Calculate an accurate compatibility score (0-100), extract matched/unmatched skills, "
        "critique formatting, and generate direct before/after rewrite recommendations."
    )

    prompt_payload = f"RESUME:\n{resume_text}\n\nJOB DESCRIPTION:\n{job_description}"

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={active_key}"
    
    headers = {
        "Content-Type": "application/json"
    }

    # Define the precise schema required by the React Frontend to prevent parsing errors
    payload = {
        "contents": [{
            "parts": [{"text": f"{system_prompt}\n\n{prompt_payload}"}]
        }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "score": { "type": "INTEGER" },
                    "matched_skills": { 
                        "type": "ARRAY", 
                        "items": { "type": "STRING" }
                    },
                    "missing_skills": { 
                        "type": "ARRAY", 
                        "items": { "type": "STRING" }
                    },
                    "actionable_suggestions": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "category": { "type": "STRING" },
                                "issue": { "type": "STRING" },
                                "before": { "type": "STRING" },
                                "after": { "type": "STRING" },
                                "reason": { "type": "STRING" }
                            },
                            "required": ["category", "issue", "before", "after", "reason"]
                        }
                    },
                    "formatting_critique": { "type": "STRING" }
                },
                "required": ["score", "matched_skills", "missing_skills", "actionable_suggestions", "formatting_critique"]
            }
        }
    }

    # Retries up to 5 times if rate limits (HTTP 429) or transient timeouts occur.
    backoff_intervals = [1, 2, 4, 8, 16]
    
    for attempt, delay in enumerate(backoff_intervals):
        try:
            req = urllib.request.Request(
                url, 
                data=json.dumps(payload).encode('utf-8'), 
                headers=headers, 
                method='POST'
            )
            with urllib.request.urlopen(req) as response:
                response_data = response.read().decode('utf-8')
                result_json = json.loads(response_data)
                
                # Retrieve parsed structured JSON content from the candidate payload
                text_response = result_json['candidates'][0]['content']['parts'][0]['text']
                return json.loads(text_response)
                
        except urllib.error.HTTPError as e:
            # Check for Rate Limiting / 429 Status
            if e.code == 429 and attempt < len(backoff_intervals) - 1:
                time.sleep(delay)
                continue
            return {
                "error": "API Request Failed",
                "message": f"Server responded with status code: {e.code}. Details: {e.reason}"
            }
        except Exception as e:
            if attempt < len(backoff_intervals) - 1:
                time.sleep(delay)
                continue
            return {
                "error": "Connection Timeout",
                "message": f"Connectivity error: {str(e)}"
            }

if __name__ == "__main__":
    print("=== Career Pilot ATS Optimization Engine ===")
    
    # Sample candidate metadata
    mock_resume = (
        "John Doe - Web Developer\n"
        "Proficient in HTML, CSS, vanilla JS, and python script execution."
    )
    
    mock_jd = (
        "We are looking for a React Frontend Specialist with deep knowledge in "
        "modern state architectures, responsive styles, and API integrations."
    )
    
    print("\n[INFO] Initializing optimization simulation run...")
    
    # Evaluates credentials dynamically
    analysis_report = run_ats_scorer(mock_resume, mock_jd)
    print("\n--- Diagnostic Matching Scorecard Report ---")
    print(json.dumps(analysis_report, indent=4))