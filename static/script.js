class ResearchAssistant {
    constructor() {
        this.currentPDF = null;
        this.qaHistory = {};
        this.initEventListeners();
        this.loadPDFs();
    }

    initEventListeners() {
        // PDF upload
        document.getElementById('pdf-upload').addEventListener('change', (e) => {
            this.uploadPDF(e.target.files[0]);
        });

        // Tab switching
        document.querySelectorAll('.tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                this.switchTab(e.target.dataset.tab);
            });
        });

        // Generate summary
        document.getElementById('generate-summary-btn').addEventListener('click', () => {
            this.generateSummary();
        });

        // Ask question
        document.getElementById('ask-btn').addEventListener('click', () => {
            this.askQuestion();
        });

        // Enter key for question input
        document.getElementById('question-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.askQuestion();
            }
        });
    }

    switchTab(tabName) {
        // Update tabs
        document.querySelectorAll('.tab').forEach(tab => {
            tab.classList.remove('active');
        });
        document.querySelector(`.tab[data-tab="${tabName}"]`).classList.add('active');

        // Update content
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.style.display = 'none';
        });
        document.getElementById(`${tabName}-tab`).style.display = 'block';

        // Load Q&A history if switching to Q&A tab
        if (tabName === 'qa' && this.currentPDF) {
            this.loadQAHistory();
        }
    }

    async loadPDFs() {
        try {
            const response = await fetch('/pdfs');
            const pdfs = await response.json();
            this.renderPDFList(pdfs);
        } catch (error) {
            console.error('Error loading PDFs:', error);
        }
    }

    renderPDFList(pdfs) {
        const pdfList = document.getElementById('pdf-list');
        pdfList.innerHTML = '';

        if (pdfs.length === 0) {
            pdfList.innerHTML = '<div style="padding: 20px; text-align: center; color: #bdc3c7;">No PDFs uploaded yet</div>';
            return;
        }

        pdfs.forEach(pdf => {
            const pdfItem = document.createElement('div');
            pdfItem.className = 'pdf-item';
            pdfItem.dataset.pdfId = pdf.id;
            pdfItem.innerHTML = `
                <div class="pdf-info">
                    <div class="pdf-name">${pdf.display_name}</div>
                    <div class="pdf-details">${pdf.page_count} pages • ${this.formatFileSize(pdf.file_size)}</div>
                </div>
                <div class="pdf-actions">
                    <button class="download-btn" onclick="app.downloadPDF('${pdf.id}')" title="Download PDF">📥</button>
                    <button class="delete-btn" onclick="app.deletePDF('${pdf.id}')" title="Delete PDF">🗑️</button>
                </div>
            `;
            pdfItem.addEventListener('click', (e) => {
                if (!e.target.classList.contains('delete-btn') && !e.target.classList.contains('download-btn')) {
                    this.selectPDF(pdf);
                }
            });
            pdfList.appendChild(pdfItem);
        });
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    async uploadPDF(file) {
        if (!file) return;

        const formData = new FormData();
        formData.append('pdf', file);

        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            if (result.success) {
                this.loadPDFs();
                this.selectPDF(result.pdf);
                this.showNotification('PDF uploaded successfully!', 'success');
            } else {
                this.showNotification(result.error || 'Error uploading PDF', 'error');
            }
        } catch (error) {
            console.error('Upload error:', error);
            this.showNotification('Error uploading PDF', 'error');
        }

        // Reset file input
        document.getElementById('pdf-upload').value = '';
    }

    async downloadPDF(pdfId) {
        try {
            const response = await fetch(`/pdf/${pdfId}/download`);
            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                
                // Get filename from response headers or use ID
                const contentDisposition = response.headers.get('content-disposition');
                let filename = `document_${pdfId}.pdf`;
                if (contentDisposition) {
                    const filenameMatch = contentDisposition.match(/filename="?(.+)"?/);
                    if (filenameMatch) filename = filenameMatch[1];
                }
                
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            } else {
                this.showNotification('Error downloading PDF', 'error');
            }
        } catch (error) {
            console.error('Download error:', error);
            this.showNotification('Error downloading PDF', 'error');
        }
    }

    async deletePDF(pdfId) {
        if (!confirm('Are you sure you want to delete this PDF? This action cannot be undone.')) return;

        try {
            const response = await fetch(`/pdf/${pdfId}`, {
                method: 'DELETE'
            });

            const result = await response.json();

            if (result.success) {
                if (this.currentPDF && this.currentPDF.id === pdfId) {
                    this.currentPDF = null;
                    this.clearContent();
                }
                this.loadPDFs();
                this.showNotification('PDF deleted successfully', 'success');
            } else {
                this.showNotification('Error deleting PDF', 'error');
            }
        } catch (error) {
            console.error('Delete error:', error);
            this.showNotification('Error deleting PDF', 'error');
        }
    }

    selectPDF(pdf) {
        // Update UI
        document.querySelectorAll('.pdf-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`.pdf-item[data-pdf-id="${pdf.id}"]`).classList.add('active');

        // Update current PDF
        this.currentPDF = pdf;
        document.getElementById('selected-pdf-name').textContent = pdf.display_name;

        // Enable buttons
        document.getElementById('generate-summary-btn').disabled = false;
        document.getElementById('question-input').disabled = false;
        document.getElementById('ask-btn').disabled = false;

        // Clear previous content
        this.clearContent();
        
        // Show PDF info
        this.showPDFInfo(pdf);
    }

    showPDFInfo(pdf) {
        const header = document.getElementById('selected-pdf-name');
        header.innerHTML = `
            ${pdf.display_name}
            <div style="font-size: 0.8em; font-weight: normal; color: #7f8c8d; margin-top: 5px;">
                ${pdf.page_count} pages • ${this.formatFileSize(pdf.file_size)} • Uploaded ${new Date(parseFloat(pdf.upload_date) * 1000).toLocaleDateString()}
            </div>
        `;
    }

    clearContent() {
        document.getElementById('summary-content').innerHTML = 
            '<div class="summary-placeholder">Select a PDF and click "Generate Summary" to get an AI-powered summary of the research paper.</div>';
        
        document.getElementById('chat-messages').innerHTML = 
            '<div class="message assistant"><strong>AI Assistant:</strong> Select a PDF and ask me any questions about its content!</div>';
        
        document.getElementById('question-input').value = '';
    }

    async generateSummary() {
        if (!this.currentPDF) return;

        const button = document.getElementById('generate-summary-btn');
        const summaryContent = document.getElementById('summary-content');

        button.innerHTML = '<span class="spinner"></span>Generating...';
        button.disabled = true;
        summaryContent.innerHTML = '<div class="summary-placeholder">Generating summary... This may take a few moments.</div>';

        try {
            const response = await fetch(`/pdf/${this.currentPDF.id}/summary`, {
                method: 'POST'
            });

            const result = await response.json();

            if (result.summary) {
                summaryContent.innerHTML = `<div style="white-space: pre-wrap; line-height: 1.6;">${result.summary}</div>`;
                this.showNotification('Summary generated successfully!', 'success');
            } else {
                summaryContent.innerHTML = '<div class="summary-placeholder">Error generating summary. Please try again.</div>';
                this.showNotification('Error generating summary', 'error');
            }
        } catch (error) {
            console.error('Summary generation error:', error);
            summaryContent.innerHTML = '<div class="summary-placeholder">Error generating summary. Please check your API key and try again.</div>';
            this.showNotification('Error generating summary', 'error');
        } finally {
            button.innerHTML = 'Generate Summary';
            button.disabled = false;
        }
    }

    async askQuestion() {
        if (!this.currentPDF) return;

        const questionInput = document.getElementById('question-input');
        const askButton = document.getElementById('ask-btn');
        const chatMessages = document.getElementById('chat-messages');
        const question = questionInput.value.trim();

        if (!question) return;

        // Add user message
        const userMessage = document.createElement('div');
        userMessage.className = 'message user';
        userMessage.innerHTML = `<strong>You:</strong> ${question}`;
        chatMessages.appendChild(userMessage);

        // Add loading message
        const loadingMessage = document.createElement('div');
        loadingMessage.className = 'message assistant';
        loadingMessage.innerHTML = '<strong>AI Assistant:</strong> <em>Thinking...</em>';
        chatMessages.appendChild(loadingMessage);

        // Clear input and disable button
        questionInput.value = '';
        askButton.disabled = true;
        chatMessages.scrollTop = chatMessages.scrollHeight;

        try {
            const response = await fetch(`/pdf/${this.currentPDF.id}/ask`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ question: question })
            });

            const result = await response.json();

            // Remove loading message
            chatMessages.removeChild(loadingMessage);

            if (result.answer) {
                const assistantMessage = document.createElement('div');
                assistantMessage.className = 'message assistant';
                assistantMessage.innerHTML = `<strong>AI Assistant:</strong> ${result.answer}`;
                chatMessages.appendChild(assistantMessage);
            } else {
                const errorMessage = document.createElement('div');
                errorMessage.className = 'message assistant';
                errorMessage.innerHTML = '<strong>AI Assistant:</strong> Sorry, I encountered an error. Please try again.';
                chatMessages.appendChild(errorMessage);
            }
        } catch (error) {
            console.error('Q&A error:', error);
            chatMessages.removeChild(loadingMessage);
            
            const errorMessage = document.createElement('div');
            errorMessage.className = 'message assistant';
            errorMessage.innerHTML = '<strong>AI Assistant:</strong> Network error. Please check your connection and try again.';
            chatMessages.appendChild(errorMessage);
        } finally {
            askButton.disabled = false;
            questionInput.focus();
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    }

    showNotification(message, type = 'info') {
        // Remove existing notifications
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(notification => notification.remove());

        // Create new notification
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        
        // Add styles
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 20px;
            border-radius: 5px;
            color: white;
            font-weight: 500;
            z-index: 1000;
            animation: slideIn 0.3s ease-out;
            max-width: 300px;
        `;
        
        if (type === 'success') {
            notification.style.background = '#27ae60';
        } else if (type === 'error') {
            notification.style.background = '#e74c3c';
        } else {
            notification.style.background = '#3498db';
        }
        
        document.body.appendChild(notification);
        
        // Remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }

    loadQAHistory() {
        // This would load persistent Q&A history if implemented
        // Currently using in-memory history only for the session
    }
}

// Initialize the application
const app = new ResearchAssistant();