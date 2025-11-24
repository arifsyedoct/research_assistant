import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SECRET_KEY = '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'
    UPLOAD_FOLDER = 'uploads'
    DATA_FOLDER = 'data'
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB max file size
    
    # LLM Configuration
    OPENAI_API_KEY = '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'
    DEFAULT_MODEL = "gpt-3.5-turbo"
    
    ALLOWED_EXTENSIONS = {'pdf'}