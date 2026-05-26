class FocusModel {
    constructor() {
        this.model = null;
        this.loaded = false;
        this.simulateMode = false;

        this.emaAlpha = 0.15;
        this.emaValue = null;

        this.smoothingFactor = 0.1;
        this.smoothedValue = null;

        this.historyWindow = [];
        this.maxHistory = 10;

        this.lastPrediction = 0;
        this.minChangeThreshold = 2;
    }

    async load() {
        if (!window.tf) {
            console.warn('TensorFlow.js not loaded, falling back to simulate mode');
            this.simulateMode = true;
            this.loaded = true;
            return;
        }

        try {
            this.model = await tf.loadLayersModel('./model/model.json');
            this.loaded = true;
            console.log('Model loaded successfully');
        } catch (error) {
            console.warn('Could not load model, falling back to simulate mode:', error.message);
            this.simulateMode = true;
            this.loaded = true;
        }
    }

    async predict(eegData) {
        if (!this.loaded) return 50;

        if (this.simulateMode) {
            return this.simulatePrediction(eegData);
        }

        try {
            const tensor = this.preprocess(eegData);
            const prediction = this.model.predict(tensor);
            const value = await prediction.data();

            tensor.dispose();
            prediction.dispose();

            let focusScore = value[0] * 100;
            focusScore = Math.max(0, Math.min(100, focusScore));

            focusScore = this.applySmoothing(focusScore);

            return Math.round(focusScore);
        } catch (error) {
            console.error('Prediction error:', error);
            return this.lastPrediction;
        }
    }

    preprocess(eegData) {
        const data = eegData.slice();
        const targetLength = 4;

        while (data.length < targetLength) {
            data.push(0);
        }

        const normalized = data.map(v => {
            const maxVal = 1000;
            return Math.max(-1, Math.min(1, v / maxVal));
        });

        return tf.tensor2d([normalized], [1, targetLength]);
    }

    applySmoothing(rawValue) {
        this.historyWindow.push(rawValue);
        if (this.historyWindow.length > this.maxHistory) {
            this.historyWindow.shift();
        }

        const movingAverage = this.historyWindow.reduce((a, b) => a + b, 0) / this.historyWindow.length;

        if (this.emaValue === null) {
            this.emaValue = movingAverage;
        } else {
            this.emaValue = this.emaAlpha * movingAverage + (1 - this.emaAlpha) * this.emaValue;
        }

        if (this.smoothedValue === null) {
            this.smoothedValue = this.emaValue;
        } else {
            const target = this.emaValue;
            this.smoothedValue = this.smoothedValue + this.smoothingFactor * (target - this.smoothedValue);
        }

        const change = Math.abs(this.smoothedValue - this.lastPrediction);
        if (change < this.minChangeThreshold) {
            this.smoothedValue = this.lastPrediction + (change * 0.3) * Math.sign(this.smoothedValue - this.lastPrediction);
        }

        this.lastPrediction = this.smoothedValue;
        return this.smoothedValue;
    }

    simulatePrediction(eegData) {
        const signalStrength = eegData.reduce((sum, val) => sum + Math.abs(val), 0) / eegData.length;
        const noise = (Math.random() - 0.5) * 30;
        let baseScore = 30 + signalStrength * 0.5 + noise;

        const time = Date.now() / 1000;
        const wave = Math.sin(time * 0.1) * 15 + Math.sin(time * 0.05) * 10;
        baseScore += wave;

        baseScore = Math.max(0, Math.min(100, baseScore));

        baseScore = this.applySmoothing(baseScore);

        return Math.round(baseScore);
    }

    resetSmoothing() {
        this.emaValue = null;
        this.smoothedValue = null;
        this.historyWindow = [];
        this.lastPrediction = 0;
    }
}
