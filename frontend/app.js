// Connect to PocketBase
const pb = new PocketBase('http://127.0.0.1:8090');

// Get DOM elements
const messagesDiv = document.getElementById('messages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const fileInput = document.getElementById('fileInput');
const currentRoomDisplay = document.getElementById('currentRoomDisplay');
const userCountDisplay = document.getElementById('userCount');
const chatArea = document.getElementById('chatArea');
const roomTabs = document.querySelectorAll('.room-tab');
const tabContents = document.querySelectorAll('.tab-content');
const createRoomBtn = document.getElementById('createRoomBtn');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const roomInfo = document.getElementById('roomInfo');
const roomIdDisplay = document.getElementById('roomIdDisplay');
const filePreview = document.getElementById('filePreview');
const fileName = document.getElementById('fileName');

let currentUsername = '';
let currentRoom = '';
let isConnected = false;
let unsubscribeFunction = null;
let roomUsers = new Set();
let currentFile = null;

// Tab switching
roomTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const tabId = tab.dataset.tab;
        
        roomTabs.forEach(t => t.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));
        
        tab.classList.add('active');
        document.getElementById(`${tabId}-tab`).classList.add('active');
    });
});

// Create new room
createRoomBtn.addEventListener('click', async () => {
    const roomName = document.getElementById('createRoomName').value.trim();
    const username = document.getElementById('createUsername').value.trim();
    
    if (!roomName || !username) {
        alert('Please enter both room name and username');
        return;
    }
    
    currentRoom = roomName.toLowerCase().replace(/\s+/g, '-');
    currentUsername = username;
    
    // Show room info
    roomIdDisplay.textContent = currentRoom;
    roomInfo.style.display = 'block';
    
    // Enable chat
    chatArea.style.display = 'block';
    currentRoomDisplay.textContent = roomName;
    messageInput.disabled = false;
    sendBtn.disabled = false;
    
    // Connect to chat
    connectToChat();
    sendSystemMessage(`${username} created the room`);
    roomUsers.add(username);
    updateUserCount();
});

// Join existing room - SIMPLIFIED VERSION
joinRoomBtn.addEventListener('click', async () => {
    const roomName = document.getElementById('joinRoomId').value.trim().toLowerCase().replace(/\s+/g, '-');
    const username = document.getElementById('joinUsername').value.trim();
    
    if (!roomName || !username) {
        alert('Please enter both room name and username');
        return;
    }
    
    currentRoom = roomName;
    currentUsername = username;
    
    // Enable chat
    chatArea.style.display = 'block';
    currentRoomDisplay.textContent = roomName;
    messageInput.disabled = false;
    sendBtn.disabled = false;
    
    // Connect to chat
    connectToChat();
    sendSystemMessage(`${username} joined the room`);
    roomUsers.add(username);
    updateUserCount();
});

// File handling
fileInput.addEventListener('change', (e) => {
    currentFile = e.target.files[0];
    if (currentFile) {
        fileName.textContent = currentFile.name;
        filePreview.style.display = 'flex';
        
        // Show image preview if it's an image
        if (currentFile.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = function(e) {
                if (filePreview.querySelector('img')) {
                    filePreview.querySelector('img').remove();
                }
                const img = document.createElement('img');
                img.src = e.target.result;
                img.style.maxWidth = '100px';
                img.style.maxHeight = '100px';
                img.style.borderRadius = '5px';
                filePreview.prepend(img);
            };
            reader.readAsDataURL(currentFile);
        }
    }
});

function clearFile() {
    currentFile = null;
    fileInput.value = '';
    filePreview.style.display = 'none';
    if (filePreview.querySelector('img')) {
        filePreview.querySelector('img').remove();
    }
}

// Send message with file attachment
async function sendMessage() {
    const messageText = messageInput.value.trim();
    
    if ((!messageText && !currentFile) || !currentUsername || !currentRoom) return;
    
    try {
        let fileUrl = '';
        let uploadedFileName = '';
        let fileType = '';
        
        // Upload file if exists
        if (currentFile) {
            const formData = new FormData();
            formData.append('file', currentFile);
            
            // Create a record with the file
            const fileRecord = await pb.collection('messages').create(formData);
            fileUrl = pb.files.getUrl(fileRecord, fileRecord.file);
            uploadedFileName = currentFile.name;
            fileType = currentFile.type;
        }
        
        // Create message in database
        await pb.collection('messages').create({
            username: currentUsername,
            message: messageText,
            room: currentRoom, // Using existing 'room' field
            file: fileUrl,
            fileName: uploadedFileName,
            fileType: fileType
        });
        
        // Clear inputs
        messageInput.value = '';
        clearFile();
        messageInput.focus();
        
    } catch (error) {
        console.error('Error sending message:', error);
        showStatus('Error sending message. Please try again.', true);
    }
}

// Function to show status message
function showStatus(message, isError = false) {
    messagesDiv.innerHTML = `<div class="status" style="color: ${isError ? '#e74c3c' : '#666'}">${message}</div>`;
}

// Function to add message to UI
function addMessageToUI(messageData, isOwnMessage = false, isSystem = false) {
    const statusElement = messagesDiv.querySelector('.status');
    if (statusElement) {
        statusElement.remove();
    }
    
    const messageElement = document.createElement('div');
    messageElement.className = `message ${isOwnMessage ? 'own' : ''} ${isSystem ? 'system' : ''}`;
    
    const timestamp = new Date(messageData.created).toLocaleTimeString();
    
    if (isSystem) {
        messageElement.innerHTML = `
            <div class="timestamp">${timestamp}</div>
            <div class="message-text">${messageData.message}</div>
        `;
    } else {
        let fileContent = '';
        if (messageData.file) {
            if (messageData.fileType && messageData.fileType.startsWith('image/')) {
                fileContent = `<img src="${messageData.file}" alt="${messageData.fileName}" onclick="window.open('${messageData.file}', '_blank')">`;
            } else if (messageData.fileType && messageData.fileType.startsWith('video/')) {
                fileContent = `<video controls><source src="${messageData.file}" type="${messageData.fileType}"></video>`;
            } else {
                fileContent = `<a href="${messageData.file}" class="file-link" target="_blank">📄 ${messageData.fileName || 'Download file'}</a>`;
            }
        }
        
        messageElement.innerHTML = `
            <div class="timestamp">${timestamp}</div>
            <div>
                <span class="username">${messageData.username}:</span>
                <span class="message-text">${messageData.message}</span>
            </div>
            ${fileContent}
        `;
    }
    
    messagesDiv.appendChild(messageElement);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// Send system message
function sendSystemMessage(message) {
    const systemMessage = {
        created: new Date().toISOString(),
        message: message,
        username: 'System',
        room: currentRoom
    };
    addMessageToUI(systemMessage, false, true);
}

// Update user count
function updateUserCount() {
    userCountDisplay.textContent = roomUsers.size;
}

// Load previous messages for current room
async function loadMessages() {
    try {
        showStatus('Loading messages...');
        
        // Use the existing 'room' field for filtering
        const records = await pb.collection('messages').getList(1, 50, {
            filter: `room = "${currentRoom}"`,
            sort: '-created'
        });
        
        if (records.items.length === 0) {
            showStatus('No messages yet. Start the conversation!');
            return;
        }
        
        messagesDiv.innerHTML = '';
        
        // Add messages in chronological order
        records.items.reverse().forEach(record => {
            const isOwn = record.username === currentUsername;
            const isSystem = record.username === 'System';
            addMessageToUI(record, isOwn, isSystem);
        });
        
    } catch (error) {
        console.error('Error loading messages:', error);
        showStatus('Error loading messages. Please refresh the page.', true);
    }
}

// Connect to real-time chat
function connectToChat() {
    try {
        if (typeof unsubscribeFunction === 'function'){
            unsubscribeFunction();
        }
        
        // Subscribe to new messages for current room
        unsubscribeFunction = pb.collection('messages').subscribe('*', function (e) {
            if (e.action === 'create' && e.record.room === currentRoom) {
                const isOwnMessage = e.record.username === currentUsername;
                const isSystem = e.record.username === 'System';
                addMessageToUI(e.record, isOwnMessage, isSystem);
            }
        });
        
        isConnected = true;
        loadMessages();
        
    } catch (error) {
        console.error('Error connecting to chat:', error);
        showStatus('Error connecting to chat. Please check your connection.', true);
    }
}

// Event listeners
sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendMessage();
    }
});

// Initialize
showStatus('Create or join a room to start chatting!');