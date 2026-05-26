class FocusApp {
    constructor() {
        this.device = new EEGDevice();
        this.model = new FocusModel();
        this.aura = new FocusAura();

        this.scoreHistory = [];
        this.maxHistory = 60;
        this.startTime = null;
        this.focusStartTime = null;
        this.totalFocusTime = 0;

        this.longHistory = [];
        this.maxLongHistory = 600;
        this.lastHistoryUpdate = 0;
        this.historyUpdateInterval = 1000;

        this.peaks = [];
        this.peakThreshold = 75;
        this.peakCooldown = 5000;
        this.lastPeakTime = 0;
        this.prevScore = 0;

        this.elements = {};
        this.trendCanvas = null;
        this.trendCtx = null;
        this.historyChart = null;
        this.lastDataTime = 0;
        this.predictInterval = 200;

        this.init();
    }

    init() {
        this.cacheElements();
        this.bindEvents();
        this.initCanvas();
        this.initTrendCanvas();
        this.initHistoryChart();
        this.startTrendRendering();
    }

    cacheElements() {
        this.elements = {
            connectBtn: document.getElementById('connectBtn'),
            demoBtn: document.getElementById('demoBtn'),
            statusIndicator: document.getElementById('statusIndicator'),
            statusText: document.getElementById('statusText'),
            statusDot: document.querySelector('.status-dot'),
            scoreValue: document.getElementById('scoreValue'),
            scoreStatus: document.getElementById('scoreStatus'),
            maxFocus: document.getElementById('maxFocus'),
            avgFocus: document.getElementById('avgFocus'),
            focusDuration: document.getElementById('focusDuration'),
            signalQuality: document.getElementById('signalQuality'),
            peakCount: document.getElementById('peakCount'),
            peakList: document.getElementById('peakList')
        };
    }

    bindEvents() {
        this.elements.connectBtn.addEventListener('click', () => this.connectDevice());
        this.elements.demoBtn.addEventListener('click', () => this.startDemo());

        window.addEventListener('deviceStatus', (event) => this.handleDeviceStatus(event));

        window.addEventListener('beforeunload', () => this.cleanup());
    }

    initCanvas() {
        const auraCanvas = document.getElementById('auraCanvas');
        this.aura.init(auraCanvas);
        this.aura.update(0);
    }

    initTrendCanvas() {
        this.trendCanvas = document.getElementById('trendCanvas');
        this.trendCtx = this.trendCanvas.getContext('2d');
        this.resizeTrendCanvas();
        window.addEventListener('resize', () => this.resizeTrendCanvas());
    }

    resizeTrendCanvas() {
        const dpr = window.devicePixelRatio || 1;
        const rect = this.trendCanvas.getBoundingClientRect();
        this.trendCanvas.width = rect.width * dpr;
        this.trendCanvas.height = 120 * dpr;
        this.trendCtx.scale(dpr, dpr);
    }

    initHistoryChart() {
        const ctx = document.getElementById('historyChart').getContext('2d');

        const gradient = ctx.createLinearGradient(0, 0, 0, 250);
        gradient.addColorStop(0, 'rgba(16, 185, 129, 0.3)');
        gradient.addColorStop(0.5, 'rgba(59, 130, 246, 0.15)');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0.1)');

        this.historyChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: '专注度',
                    data: [],
                    borderColor: 'rgba(59, 130, 246, 0.8)',
                    backgroundColor: gradient,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    pointHoverBackgroundColor: 'rgba(59, 130, 246, 1)',
                    pointHoverBorderColor: '#fff',
                    pointHoverBorderWidth: 2
                }, {
                    label: '峰值',
                    data: [],
                    borderColor: 'transparent',
                    backgroundColor: 'rgba(239, 68, 68, 0.9)',
                    pointRadius: 6,
                    pointBackgroundColor: 'rgba(239, 68, 68, 0.9)',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    pointHoverRadius: 8,
                    showLine: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 300
                },
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(21, 29, 51, 0.95)',
                        titleColor: '#f1f5f9',
                        bodyColor: '#94a3b8',
                        borderColor: 'rgba(148, 163, 184, 0.2)',
                        borderWidth: 1,
                        padding: 12,
                        cornerRadius: 8,
                        displayColors: false,
                        callbacks: {
                            title: (items) => {
                                if (items.length > 0) {
                                    return items[0].label;
                                }
                                return '';
                            },
                            label: (item) => {
                                return `专注度: ${item.raw} 分`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        display: true,
                        grid: {
                            color: 'rgba(100, 116, 139, 0.1)',
                            drawBorder: false
                        },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.6)',
                            font: {
                                size: 11
                            },
                            maxTicksLimit: 10,
                            maxRotation: 0
                        }
                    },
                    y: {
                        display: true,
                        min: 0,
                        max: 100,
                        grid: {
                            color: 'rgba(100, 116, 139, 0.1)',
                            drawBorder: false
                        },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.6)',
                            font: {
                                size: 11
                            },
                            stepSize: 25,
                            callback: (value) => {
                                return value + '';
                            }
                        }
                    }
                }
            }
        });
    }

    async connectDevice() {
        this.updateStatus('connecting');

        try {
            await this.device.connect();
            this.startDataProcessing();
        } catch (error) {
            console.error('Failed to connect:', error);
            this.updateStatus('error');
        }
    }

    async startDemo() {
        this.updateStatus('connecting');

        await this.model.load();
        this.device.startSimulate();
        this.startDataProcessing();
        this.updateStatus('connected_simulate');
    }

    async startDataProcessing() {
        await this.model.load();

        this.scoreHistory = [];
        this.longHistory = [];
        this.peaks = [];
        this.startTime = Date.now();
        this.focusStartTime = null;
        this.totalFocusTime = 0;
        this.lastHistoryUpdate = 0;
        this.lastPeakTime = 0;
        this.prevScore = 0;
        this.model.resetSmoothing();

        this.updatePeakDisplay();

        if (this.historyChart) {
            this.historyChart.data.labels = [];
            this.historyChart.data.datasets[0].data = [];
            this.historyChart.data.datasets[1].data = [];
            this.historyChart.update('none');
        }

        this.device.onData((data) => {
            this.processData(data);
        });
    }

    async processData(data) {
        const now = Date.now();
        if (now - this.lastDataTime < this.predictInterval) return;
        this.lastDataTime = now;

        try {
            const score = await this.model.predict(data);

            this.scoreHistory.push({ time: now, score });
            if (this.scoreHistory.length > this.maxHistory) {
                this.scoreHistory.shift();
            }

            this.updateLongHistory(now, score);
            this.detectPeak(now, score);

            this.aura.update(score);
            this.updateScoreDisplay(score);
            this.updateMetrics(score);

            this.prevScore = score;
        } catch (error) {
            console.error('Processing error:', error);
        }
    }

    updateLongHistory(now, score) {
        if (now - this.lastHistoryUpdate < this.historyUpdateInterval) return;
        this.lastHistoryUpdate = now;

        const timeStr = new Date(now).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });

        this.longHistory.push({ time: now, timeStr, score });

        if (this.longHistory.length > this.maxLongHistory) {
            this.longHistory.shift();
        }

        if (this.historyChart) {
            this.historyChart.data.labels = this.longHistory.map(h => h.timeStr);
            this.historyChart.data.datasets[0].data = this.longHistory.map(h => h.score);

            const peakData = this.longHistory.map(h => {
                const isPeak = this.peaks.some(p => Math.abs(p.time - h.time) < 1000);
                return isPeak ? h.score : null;
            });
            this.historyChart.data.datasets[1].data = peakData;

            this.historyChart.update('none');
        }
    }

    detectPeak(now, score) {
        if (score < this.peakThreshold) return;

        if (now - this.lastPeakTime < this.peakCooldown) return;

        const scoreChange = score - this.prevScore;
        if (scoreChange < 10) return;

        this.lastPeakTime = now;
        const timeStr = new Date(now).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });

        const peak = {
            time: now,
            timeStr,
            score: score
        };

        this.peaks.push(peak);

        if (this.peaks.length > 50) {
            this.peaks.shift();
        }

        this.updatePeakDisplay();
    }

    updatePeakDisplay() {
        this.elements.peakCount.textContent = this.peaks.length;

        if (this.peaks.length === 0) {
            this.elements.peakList.innerHTML = '<div class="peak-empty">暂无峰值记录</div>';
            return;
        }

        const recentPeaks = this.peaks.slice(-10).reverse();
        const html = recentPeaks.map((peak, index) => `
            <div class="peak-item">
                <span class="peak-time">${peak.timeStr}</span>
                <span class="peak-score">${peak.score}</span>
                <span class="peak-badge">峰值</span>
            </div>
        `).join('');

        this.elements.peakList.innerHTML = html;
    }

    updateScoreDisplay(score) {
        this.elements.scoreValue.textContent = score;

        let status = '';
        if (score < 30) {
            status = '需要调整';
        } else if (score < 60) {
            status = '状态一般';
        } else if (score < 80) {
            status = '专注良好';
        } else {
            status = '高度专注';
        }
        this.elements.scoreStatus.textContent = status;

        const signal = this.calculateSignalQuality(score);
        this.elements.signalQuality.textContent = signal;
    }

    calculateSignalQuality(score) {
        if (this.scoreHistory.length < 5) return '--';

        const recent = this.scoreHistory.slice(-10).map(h => h.score);
        const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
        const variance = recent.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / recent.length;
        const stdDev = Math.sqrt(variance);

        if (stdDev < 5) return '优秀';
        if (stdDev < 15) return '良好';
        if (stdDev < 25) return '一般';
        return '较差';
    }

    updateMetrics(score) {
        const scores = this.scoreHistory.map(h => h.score);

        const maxScore = scores.length > 0 ? Math.max(...scores) : 0;
        this.elements.maxFocus.textContent = Math.round(maxScore);

        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        this.elements.avgFocus.textContent = avgScore;

        const now = Date.now();
        if (score >= 60) {
            if (!this.focusStartTime) {
                this.focusStartTime = now;
            }
        } else {
            if (this.focusStartTime) {
                this.totalFocusTime += now - this.focusStartTime;
                this.focusStartTime = null;
            }
        }

        let totalFocusMs = this.totalFocusTime;
        if (this.focusStartTime) {
            totalFocusMs += now - this.focusStartTime;
        }

        const minutes = Math.floor(totalFocusMs / 60000);
        const seconds = Math.floor((totalFocusMs % 60000) / 1000);
        this.elements.focusDuration.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    updateStatus(status) {
        const { statusDot, statusText } = this.elements;

        statusDot.className = 'status-dot';

        switch (status) {
            case 'connected':
                statusDot.classList.add('connected');
                statusText.textContent = '已连接';
                break;
            case 'connected_simulate':
                statusDot.classList.add('connected');
                statusText.textContent = '演示模式';
                break;
            case 'connecting':
                statusDot.classList.add('connecting');
                statusText.textContent = '连接中...';
                break;
            case 'disconnected':
                statusText.textContent = '已断开';
                break;
            case 'reconnecting':
                statusDot.classList.add('connecting');
                statusText.textContent = '重连中...';
                break;
            case 'waiting_for_device':
                statusDot.classList.add('connecting');
                statusText.textContent = '等待设备...';
                break;
            case 'reconnect_failed':
                statusText.textContent = '重连失败';
                break;
            case 'connection_failed':
                statusText.textContent = '连接失败';
                break;
            case 'error':
                statusText.textContent = '错误';
                break;
            default:
                statusText.textContent = '未连接';
        }
    }

    handleDeviceStatus(event) {
        const { status, extra } = event.detail;
        this.updateStatus(status);

        if (status === 'connected') {
            this.startDataProcessing();
        }

        if (status === 'disconnected' && !this.device.isConnected()) {
            this.aura.update(0);
            this.elements.scoreValue.textContent = '0';
            this.elements.scoreStatus.textContent = '连接已断开';
        }
    }

    startTrendRendering() {
        const render = () => {
            this.renderTrend();
            requestAnimationFrame(render);
        };
        render();
    }

    renderTrend() {
        const ctx = this.trendCtx;
        const canvas = this.trendCanvas;
        const rect = canvas.getBoundingClientRect();
        const w = rect.width;
        const h = 120;

        ctx.clearRect(0, 0, w, h);

        if (this.scoreHistory.length < 2) {
            this.drawTrendPlaceholder(w, h);
            return;
        }

        this.drawTrendGrid(w, h);
        this.drawTrendLine(w, h);
    }

    drawTrendPlaceholder(w, h) {
        const ctx = this.trendCtx;
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(20, h / 2);
        ctx.lineTo(w - 20, h / 2);
        ctx.stroke();
        ctx.restore();
    }

    drawTrendGrid(w, h) {
        const ctx = this.trendCtx;
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.1)';
        ctx.lineWidth = 1;

        const levels = [25, 50, 75];
        for (const level of levels) {
            const y = h - (level / 100) * (h - 20) - 10;
            ctx.beginPath();
            ctx.moveTo(20, y);
            ctx.lineTo(w - 20, y);
            ctx.stroke();
        }

        ctx.restore();
    }

    drawTrendLine(w, h) {
        const ctx = this.trendCtx;
        const padding = 20;
        const usableWidth = w - padding * 2;
        const usableHeight = h - 20;

        const now = Date.now();
        const cutoff = now - 60000;

        const recentData = this.scoreHistory.filter(h => h.time > cutoff);
        if (recentData.length < 2) return;

        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, 'rgba(16, 185, 129, 0.1)');
        gradient.addColorStop(0.5, 'rgba(59, 130, 246, 0.1)');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0.1)');

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(padding, h - 10);

        for (let i = 0; i < recentData.length; i++) {
            const item = recentData[i];
            const timeOffset = (item.time - cutoff) / 60000;
            const x = padding + timeOffset * usableWidth;
            const y = h - (item.score / 100) * usableHeight - 10;

            if (i === 0) {
                ctx.lineTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }

        ctx.lineTo(w - padding, h - 10);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        for (let i = 0; i < recentData.length; i++) {
            const item = recentData[i];
            const timeOffset = (item.time - cutoff) / 60000;
            const x = padding + timeOffset * usableWidth;
            const y = h - (item.score / 100) * usableHeight - 10;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }

        const lineGradient = ctx.createLinearGradient(0, 0, w, 0);
        lineGradient.addColorStop(0, 'rgba(239, 68, 68, 0.8)');
        lineGradient.addColorStop(0.5, 'rgba(59, 130, 246, 0.8)');
        lineGradient.addColorStop(1, 'rgba(16, 185, 129, 0.8)');

        ctx.strokeStyle = lineGradient;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        if (recentData.length > 0) {
            const lastItem = recentData[recentData.length - 1];
            const x = padding + ((lastItem.time - cutoff) / 60000) * usableWidth;
            const y = h - (lastItem.score / 100) * usableHeight - 10;

            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${this.getScoreColor(lastItem.score)}, 1)`;
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }

    getScoreColor(score) {
        if (score < 30) return '239, 68, 68';
        if (score < 60) return '245, 158, 11';
        if (score < 80) return '59, 130, 246';
        return '16, 185, 129';
    }

    cleanup() {
        if (this.device) {
            this.device.disconnect();
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new FocusApp();
});
