// index.js: Manages the application's entry point, room creation, and joining logic.
// This file has been refactored to ensure Ably connection is stable before allowing user interaction.

const ABLY_API_KEY = 'nc5NGw.wSmsXg:SMs5pD5aJ4hGMvNZnd7pJp2lYS2X1iCmWm_yeLx_pkk';

document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Element References ---
    const ui = {
        createRoomBtn: document.getElementById('createRoomBtn'),
        joinRoomBtn: document.getElementById('joinRoomBtn'),
        roomCodeInput: document.getElementById('roomCodeInput'),
        notificationArea: document.getElementById('notification-area'),
        actionPanel: document.getElementById('action-panel'),
        waitingPanel: document.getElementById('waiting-panel'),
        displayRoomCode: document.getElementById('displayRoomCode'),
        copyCodeBtn: document.getElementById('copyCodeBtn'),
        copyFeedback: document.getElementById('copy-feedback'),
    };

    let realtime; // Ably realtime instance

    /**
     * Shows a notification message in the UI.
     * @param {string} message - The message to display.
     * @param {'success'|'error'} type - The type of notification.
     * @param {number} duration - How long the message should be visible in ms.
     */
    const showNotification = (message, type = 'error', duration = 3500) => {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        ui.notificationArea.innerHTML = '';
        ui.notificationArea.appendChild(notification);
        setTimeout(() => {
            notification.remove();
        }, duration);
    };
    
    /**
     * Generates a random 6-character room code.
     * @returns {string} The generated room code.
     */
    const generateRoomCode = () => {
        return Math.random().toString(36).substring(2, 8).toUpperCase();
    };

    /**
     * Initializes the Ably connection and sets up connection state listeners.
     */
    const initializeAblyConnection = () => {
        realtime = new Ably.Realtime({ 
            key: ABLY_API_KEY,
            // Automatically recover connection state for 2 minutes
            recover: (lastConnectionDetails, cb) => cb(true) 
        });

        realtime.connection.on('connected', () => {
            console.log('✅ Ably connection established.');
            // Enable UI controls now that we are connected
            ui.createRoomBtn.disabled = false;
            ui.joinRoomBtn.disabled = false;
            ui.roomCodeInput.disabled = false;
            ui.createRoomBtn.textContent = '创建新对局';
        });

        realtime.connection.on('failed', (error) => {
            console.error('Ably connection failed:', error);
            showNotification(`连接实时服务器失败: ${error.reason.message}`);
            ui.createRoomBtn.disabled = true;
            ui.joinRoomBtn.disabled = true;
        });

        realtime.connection.on('connecting', () => {
             console.log('Connecting to Ably...');
             ui.createRoomBtn.innerHTML = '<div class="spinner"></div> 连接中...';
        });
    };
    
    /**
     * Handles the "Create Room" button click event.
     */
    const handleCreateRoom = async () => {
        ui.createRoomBtn.disabled = true;
        const roomCode = generateRoomCode();
        const channel = realtime.channels.get(`xiangqi:${roomCode}`);

        try {
            // Use 'await' to ensure the creator enters the presence set successfully.
            await channel.presence.enter({ player: 'red' });
            
            localStorage.setItem('xiangqi_room', roomCode);
            localStorage.setItem('xiangqi_color', 'red');

            ui.displayRoomCode.textContent = roomCode;
            ui.actionPanel.classList.add('hidden');
            ui.waitingPanel.classList.remove('hidden');

            // Wait for the black player to join
            channel.presence.subscribe('enter', (member) => {
                if (member.data.player === 'black') {
                    // Navigate to game page once opponent joins
                    window.location.href = `game.html?room=${roomCode}`;
                }
            });
        } catch (error) {
            console.error('Error creating room:', error);
            showNotification('创建房间失败，请刷新页面重试。');
            ui.createRoomBtn.disabled = false; // Re-enable on failure
        }
    };

    /**
     * Handles the "Join Room" button click event.
     */
    const handleJoinRoom = async () => {
        const roomCode = ui.roomCodeInput.value.trim().toUpperCase();
        if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
            showNotification('请输入有效的6位房间码。');
            return;
        }

        ui.joinRoomBtn.disabled = true;
        ui.joinRoomBtn.innerHTML = '<div class="spinner"></div>';

        const channel = realtime.channels.get(`xiangqi:${roomCode}`);
        
        try {
            // Use 'await' to get the current presence state reliably.
            const presence = await channel.presence.get();

            if (presence.length === 0) {
                showNotification('房间不存在或已过期。');
            } else if (presence.length === 1 && presence[0].data.player === 'red') {
                // Room is valid and has one player, join as black.
                localStorage.setItem('xiangqi_room', roomCode);
                localStorage.setItem('xiangqi_color', 'black');
                await channel.presence.enter({ player: 'black' });
                window.location.href = `game.html?room=${roomCode}`;
            } else {
                showNotification('房间已满或无法加入。');
            }
        } catch (error) {
            console.error('Error joining room:', error);
            showNotification('加入房间时发生网络错误。');
        } finally {
            ui.joinRoomBtn.disabled = false;
            ui.joinRoomBtn.textContent = '加入';
        }
    };
    
    /**
     * Handles copying the room code to the clipboard.
     */
    const handleCopyCode = () => {
        navigator.clipboard.writeText(ui.displayRoomCode.textContent).then(() => {
            ui.copyFeedback.textContent = '已复制到剪贴板！';
            setTimeout(() => { ui.copyFeedback.textContent = ''; }, 2000);
        }).catch(err => {
            console.error('Failed to copy code:', err);
            ui.copyFeedback.textContent = '复制失败';
        });
    };

    // --- Event Listeners ---
    ui.createRoomBtn.addEventListener('click', handleCreateRoom);
    ui.joinRoomBtn.addEventListener('click', handleJoinRoom);
    ui.copyCodeBtn.addEventListener('click', handleCopyCode);
    ui.roomCodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleJoinRoom();
    });
    ui.roomCodeInput.addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase();
    });

    // --- Initialization ---
    initializeAblyConnection();
});