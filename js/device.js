class EEGDevice {
    constructor() {
        this.device = null;
        this.connected = false;
        this.dataCallback = null;
        this.simulateMode = false;
        this.simulateInterval = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 2000;
        this.lastKnownDevice = null;
        this.autoReconnectEnabled = true;
        this.disconnectNotified = false;
        this.usbListeners = [];
    }

    async connect() {
        if (typeof navigator.usb === 'undefined') {
            console.warn('WebUSB not supported, falling back to simulate mode');
            this.startSimulate();
            return;
        }

        try {
            const filters = [
                { vendorId: 0x0483, productId: 0x5740 },
                { vendorId: 0x0483, productId: 0x5750 },
                { classCode: 255 },
            ];

            const device = await navigator.usb.requestDevice({
                filters: filters.length > 0 ? filters : undefined
            });

            await this.openDevice(device);
        } catch (error) {
            console.error('Connection failed:', error);
            this.notifyStatus('connection_failed', error.message);
            throw error;
        }
    }

    async openDevice(device) {
        this.device = device;
        this.disconnectNotified = false;

        await device.open();

        if (device.configuration === null) {
            const configs = device.configurations;
            if (configs && configs.length > 0) {
                await device.selectConfiguration(configs[0].configurationValue);
            }
        }

        const interfaces = device.configuration.interfaces;
        let foundInterface = false;

        for (const iface of interfaces) {
            for (const alt of iface.alternates) {
                for (const endpoint of alt.endpoints) {
                    if (endpoint.direction === 'in') {
                        try {
                            await device.claimInterface(iface.interfaceNumber);
                            foundInterface = true;
                            break;
                        } catch (e) {
                            console.debug('Could not claim interface:', iface.interfaceNumber);
                        }
                    }
                }
                if (foundInterface) break;
            }
            if (foundInterface) break;
        }

        this.connected = true;
        this.reconnectAttempts = 0;
        this.lastKnownDevice = { vendorId: device.vendorId, productId: device.productId };
        this.notifyStatus('connected');

        this.setupUsbListeners();
        this.startDataPolling();
    }

    setupUsbListeners() {
        this.clearUsbListeners();

        const disconnectHandler = (event) => {
            if (this.device && event.device === this.device) {
                console.log('Device disconnected via USB event');
                this.handleDisconnect();
            }
        };

        const connectHandler = async (event) => {
            console.log('USB device connected:', event.device);
            if (!this.connected && this.autoReconnectEnabled) {
                if (this.shouldReconnectToDevice(event.device)) {
                    console.log('Attempting auto-reconnect to known device...');
                    try {
                        await this.openDevice(event.device);
                    } catch (error) {
                        console.error('Auto-reconnect failed:', error);
                        this.startReconnectLoop();
                    }
                }
            }
        };

        navigator.usb.addEventListener('disconnect', disconnectHandler);
        navigator.usb.addEventListener('connect', connectHandler);

        this.usbListeners = [
            { type: 'disconnect', handler: disconnectHandler },
            { type: 'connect', handler: connectHandler }
        ];
    }

    clearUsbListeners() {
        for (const listener of this.usbListeners) {
            navigator.usb.removeEventListener(listener.type, listener.handler);
        }
        this.usbListeners = [];
    }

    shouldReconnectToDevice(device) {
        if (this.lastKnownDevice) {
            return device.vendorId === this.lastKnownDevice.vendorId &&
                   device.productId === this.lastKnownDevice.productId;
        }
        return true;
    }

    handleDisconnect() {
        if (this.disconnectNotified) return;
        this.disconnectNotified = true;

        this.connected = false;
        this.device = null;
        this.notifyStatus('disconnected');

        if (this.autoReconnectEnabled) {
            this.startReconnectLoop();
        }
    }

    async startReconnectLoop() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.log('Max reconnect attempts reached');
            this.notifyStatus('reconnect_failed');
            return;
        }

        this.reconnectAttempts++;
        this.notifyStatus('reconnecting', this.reconnectAttempts);

        await new Promise(resolve => setTimeout(resolve, this.reconnectDelay));

        if (this.connected) return;

        try {
            const devices = await navigator.usb.getDevices();
            const knownDevice = devices.find(d => this.shouldReconnectToDevice(d));

            if (knownDevice) {
                console.log('Found known device, attempting to connect...');
                await this.openDevice(knownDevice);
                return;
            }

            console.log('No known device found, waiting for USB connect event...');
            this.notifyStatus('waiting_for_device');

        } catch (error) {
            console.error('Reconnect attempt failed:', error);
            this.startReconnectLoop();
        }
    }

    async startDataPolling() {
        const poll = async () => {
            if (!this.connected || !this.device) return;

            try {
                const result = await this.device.transferIn(1, 64);
                if (result.data && result.data.byteLength > 0) {
                    const data = this.parseData(result.data);
                    if (data && this.dataCallback) {
                        this.dataCallback(data);
                    }
                }
            } catch (error) {
                if (error.name === 'NotFoundError') {
                    console.log('Device not found during polling, likely disconnected');
                    this.handleDisconnect();
                    return;
                }
                console.debug('Poll error:', error);
            }

            if (this.connected) {
                setTimeout(poll, 10);
            }
        };

        poll();
    }

    parseData(dataView) {
        const data = [];
        const numChannels = 4;
        const bytesPerSample = 2;

        for (let i = 0; i < numChannels; i++) {
            const offset = i * bytesPerSample;
            if (offset + bytesPerSample <= dataView.byteLength) {
                const value = dataView.getInt16(offset, true);
                data.push(value / 1000);
            } else {
                data.push(0);
            }
        }

        return data;
    }

    startSimulate() {
        this.simulateMode = true;
        this.connected = true;
        this.notifyStatus('connected_simulate');

        let phase = 0;
        this.simulateInterval = setInterval(() => {
            phase += 0.05;
            const data = [
                Math.sin(phase) * 50 + Math.random() * 20,
                Math.sin(phase + 1) * 45 + Math.random() * 18,
                Math.sin(phase + 2) * 55 + Math.random() * 22,
                Math.sin(phase + 3) * 48 + Math.random() * 19
            ];

            if (this.dataCallback) {
                this.dataCallback(data);
            }
        }, 50);
    }

    stopSimulate() {
        if (this.simulateInterval) {
            clearInterval(this.simulateInterval);
            this.simulateInterval = null;
        }
        this.simulateMode = false;
    }

    async disconnect() {
        this.autoReconnectEnabled = false;
        this.clearUsbListeners();
        this.stopSimulate();

        if (this.device) {
            try {
                await this.device.close();
            } catch (error) {
                console.debug('Error closing device:', error);
            }
        }

        this.device = null;
        this.connected = false;
        this.notifyStatus('disconnected');
    }

    onData(callback) {
        this.dataCallback = callback;
    }

    notifyStatus(status, extra) {
        const event = new CustomEvent('deviceStatus', { detail: { status, extra } });
        window.dispatchEvent(event);
    }

    isConnected() {
        return this.connected;
    }

    getSimulateMode() {
        return this.simulateMode;
    }
}
