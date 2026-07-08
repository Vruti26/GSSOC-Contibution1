import unittest
from unittest.mock import patch, MagicMock
import json
import io

# Import the logic directly from your engine file
from career_pilot_ats import run_ats_scorer

class TestCareerPilotATSEngine(unittest.TestCase):
    
    def setUp(self):
        self.mock_resume = "John Doe - React Developer"
        self.mock_jd = "Looking for a React Specialist"
        self.mock_api_key = "AIzaSyFakeKey_123456789"
        
        # This matches the schema that the React frontend expects
        self.expected_response_payload = {
            "score": 85,
            "matched_skills": ["React"],
            "missing_skills": ["TypeScript"],
            "actionable_suggestions": [
                {
                    "category": "Technical Skill",
                    "issue": "Missing TypeScript keyword",
                    "before": "React developer",
                    "after": "React and TypeScript developer",
                    "reason": "Satisfies the hard technical requirement in the job post."
                }
            ],
            "formatting_critique": "Looks great, simple layout."
        }

    @patch('urllib.request.urlopen')
    def test_run_ats_scorer_success(self, mock_urlopen):
        """
        Tests that run_ats_scorer correctly processes a successful, structured 
        response from the Gemini API without making a real network call.
        """
        # Create a mock response object
        mock_response = MagicMock()
        
        # Gemini wraps its responses in a candidates -> content -> parts structure
        gemini_wrapper = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(self.expected_response_payload)
                            }
                        ]
                    }
                }
            ]
        }
        
        # Configure mock to return our json string
        mock_response.read.return_value = json.dumps(gemini_wrapper).encode('utf-8')
        mock_urlopen.return_value.__enter__.return_value = mock_response

        # Execute the scoring function with the mock key
        result = run_ats_scorer(self.mock_resume, self.mock_jd, user_api_key=self.mock_api_key)

        # Assertions to verify our schema mapping was flawless
        self.assertNotIn("error", result)
        self.assertEqual(result["score"], 85)
        self.assertIn("React", result["matched_skills"])
        self.assertEqual(len(result["actionable_suggestions"]), 1)
        self.assertEqual(result["actionable_suggestions"][0]["category"], "Technical Skill")

    def test_run_ats_scorer_missing_key(self):
        """
        Tests that the engine returns a clean error dictionary instead of crashing
        if no API key is provided or configured.
        """
        # Explicitly run with no active keys
        with patch.dict('os.environ', {}, clear=True):
            result = run_ats_scorer(self.mock_resume, self.mock_jd, user_api_key="")
            
            self.assertIn("error", result)
            self.assertEqual(result["error"], "API Key Missing")

if __name__ == "__main__":
    unittest.main()