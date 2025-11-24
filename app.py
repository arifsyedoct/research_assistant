from flask import Flask, render_template, request, jsonify, send_file
import os
import json
import uuid
from PyPDF2 import PdfReader
from config import Config

app = Flask(__name__)
app.config.from_object(Config)

# Ensure directories exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['DATA_FOLDER'], exist_ok=True)

PDF_METADATA_FILE = os.path.join(app.config['DATA_FOLDER'], 'pdf_metadata.json')

def load_pdf_metadata():
    """Load PDF metadata from JSON file"""
    if os.path.exists(PDF_METADATA_FILE):
        with open(PDF_METADATA_FILE, 'r') as f:
            return json.load(f)
    return []

def save_pdf_metadata(data):
    """Save PDF metadata to JSON file"""
    with open(PDF_METADATA_FILE, 'w') as f:
        json.dump(data, f, indent=2)

def extract_text_from_pdf(file_path):
    """Extract text from PDF file"""
    try:
        reader = PdfReader(file_path)
        text = ""
        for page in reader.pages:
            text += page.extract_text() + "\n"
        return text.strip()
    except Exception as e:
        return f"Error extracting text: {str(e)}"

def allowed_file(filename):
    """Check if file is allowed"""
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in app.config['ALLOWED_EXTENSIONS']

def generate_ai_summary(text):
    """Generate AI summary using OpenAI API"""
    if not app.config['OPENAI_API_KEY']:
        return "Error: OpenAI API key not configured. Please set OPENAI_API_KEY environment variable."
    
    try:
        from openai import OpenAI
        client = OpenAI(api_key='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')
        
        response = client.chat.completions.create(
            model=app.config['DEFAULT_MODEL'],
            messages=[
                {"role": "system", "content": "You are a research assistant. Provide a concise, structured summary of academic papers."},
                {"role": "user", "content": f"Please provide a structured summary (200-300 words) of this research paper covering: 1) Research Problem & Objectives, 2) Methodology, 3) Key Findings, 4) Conclusions. Here is the text:\n\n{text[:12000]}"}
            ],
            max_tokens=500,
            temperature=0.3
        )
        return response.choices[0].message.content
    except Exception as e:
        return f"Error generating summary: {str(e)}"

def ask_ai_question(text, question):
    """Answer questions about the PDF content"""
    if not app.config['OPENAI_API_KEY']:
        return "Error: OpenAI API key not configured. Please set OPENAI_API_KEY environment variable."
    
    try:
        from openai import OpenAI
        client = OpenAI(api_key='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')
        
        response = client.chat.completions.create(
            model=app.config['DEFAULT_MODEL'],
            messages=[
                {"role": "system", "content": "You are a research assistant. Answer questions based ONLY on the provided research paper text. If the answer cannot be found in the text, say so."},
                {"role": "user", "content": f"Research Paper Text:\n{text[:12000]}\n\nQuestion: {question}\n\nAnswer based on the text above:"}
            ],
            max_tokens=400,
            temperature=0.3
        )
        return response.choices[0].message.content
    except Exception as e:
        return f"Error generating answer: {str(e)}"

@app.route('/')
def index():
    """Main page"""
    pdfs = load_pdf_metadata()
    return render_template('index.html', pdfs=pdfs)

@app.route('/upload', methods=['POST'])
def upload_pdf():
    """Handle PDF upload"""
    if 'pdf' not in request.files:
        return jsonify({'error': 'No file selected'}), 400
    
    file = request.files['pdf']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if file and allowed_file(file.filename):
        # Generate unique ID for the file
        file_id = str(uuid.uuid4())
        filename = f"{file_id}_{file.filename}"
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(file_path)
        
        # Extract text from PDF
        text = extract_text_from_pdf(file_path)
        
        # Create PDF metadata record
        pdf_metadata = {
            'id': file_id,
            'original_filename': file.filename,
            'display_name': file.filename.rsplit('.', 1)[0],
            'stored_filename': filename,
            'file_path': file_path,
            'text_content': text,
            'file_size': os.path.getsize(file_path),
            'upload_date': str(os.path.getctime(file_path)),
            'page_count': len(PdfReader(file_path).pages) if text and not text.startswith('Error') else 0
        }
        
        # Save metadata
        pdfs = load_pdf_metadata()
        pdfs.append(pdf_metadata)
        save_pdf_metadata(pdfs)
        
        return jsonify({
            'success': True,
            'pdf': pdf_metadata
        })
    
    return jsonify({'error': 'Invalid file type. Please upload PDF files only.'}), 400

@app.route('/pdfs', methods=['GET'])
def get_pdfs():
    """Get list of all PDFs"""
    pdfs = load_pdf_metadata()
    return jsonify(pdfs)

@app.route('/pdf/<pdf_id>', methods=['GET'])
def get_pdf(pdf_id):
    """Get specific PDF metadata"""
    pdfs = load_pdf_metadata()
    pdf = next((p for p in pdfs if p['id'] == pdf_id), None)
    if pdf:
        return jsonify(pdf)
    return jsonify({'error': 'PDF not found'}), 404

@app.route('/pdf/<pdf_id>/download', methods=['GET'])
def download_pdf(pdf_id):
    """Download the actual PDF file"""
    pdfs = load_pdf_metadata()
    pdf = next((p for p in pdfs if p['id'] == pdf_id), None)
    
    if not pdf or not os.path.exists(pdf['file_path']):
        return jsonify({'error': 'PDF file not found'}), 404
    
    return send_file(pdf['file_path'], 
                     as_attachment=True, 
                     download_name=pdf['original_filename'])

@app.route('/pdf/<pdf_id>/summary', methods=['POST'])
def generate_summary(pdf_id):
    """Generate AI summary for a PDF"""
    pdfs = load_pdf_metadata()
    pdf = next((p for p in pdfs if p['id'] == pdf_id), None)
    
    if not pdf:
        return jsonify({'error': 'PDF not found'}), 404
    
    summary = generate_ai_summary(pdf['text_content'])
    return jsonify({'summary': summary})

@app.route('/pdf/<pdf_id>/ask', methods=['POST'])
def ask_question(pdf_id):
    """Ask question about PDF content"""
    data = request.get_json()
    question = data.get('question', '')
    
    if not question:
        return jsonify({'error': 'Question is required'}), 400
    
    pdfs = load_pdf_metadata()
    pdf = next((p for p in pdfs if p['id'] == pdf_id), None)
    
    if not pdf:
        return jsonify({'error': 'PDF not found'}), 404
    
    answer = ask_ai_question(pdf['text_content'], question)
    return jsonify({'answer': answer})

@app.route('/pdf/<pdf_id>', methods=['DELETE'])
def delete_pdf(pdf_id):
    """Delete a PDF and its metadata"""
    pdfs = load_pdf_metadata()
    pdf = next((p for p in pdfs if p['id'] == pdf_id), None)
    
    if not pdf:
        return jsonify({'error': 'PDF not found'}), 404
    
    # Remove PDF file from filesystem
    try:
        if os.path.exists(pdf['file_path']):
            os.remove(pdf['file_path'])
    except Exception as e:
        print(f"Error deleting file: {e}")
    
    # Remove from metadata
    pdfs = [p for p in pdfs if p['id'] != pdf_id]
    save_pdf_metadata(pdfs)
    
    return jsonify({'success': True})

@app.route('/storage-info', methods=['GET'])
def storage_info():
    """Get information about stored files"""
    pdfs = load_pdf_metadata()
    total_size = sum(pdf.get('file_size', 0) for pdf in pdfs)
    
    return jsonify({
        'total_pdfs': len(pdfs),
        'total_size_bytes': total_size,
        'total_size_mb': round(total_size / (1024 * 1024), 2)
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)