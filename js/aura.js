class FocusAura {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.score = 0;
        this.targetScore = 0;
        this.animatedScore = 0;
        this.time = 0;
        this.particles = [];
        this.rings = [];
        this.width = 800;
        this.height = 800;
    }

    init(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.resize();
        this.initRings();
        this.initParticles();
        window.addEventListener('resize', () => this.resize());
        this.animate();
    }

    resize() {
        const container = this.canvas.parentElement;
        const size = Math.min(container.clientWidth, container.clientHeight, 600);
        this.width = size;
        this.height = size;
        this.canvas.width = size * window.devicePixelRatio;
        this.canvas.height = size * window.devicePixelRatio;
        this.canvas.style.width = size + 'px';
        this.canvas.style.height = size + 'px';
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }

    initRings() {
        this.rings = [
            { radius: 0.25, color: [59, 130, 246], speed: 1.0, width: 3 },
            { radius: 0.32, color: [6, 182, 212], speed: 0.8, width: 2 },
            { radius: 0.38, color: [139, 92, 246], speed: 1.2, width: 2 },
            { radius: 0.45, color: [16, 185, 129], speed: 0.6, width: 4 },
            { radius: 0.52, color: [245, 158, 11], speed: 1.5, width: 2 },
        ];
    }

    initParticles() {
        this.particles = [];
        const count = 80;
        for (let i = 0; i < count; i++) {
            this.particles.push({
                angle: Math.random() * Math.PI * 2,
                radius: 0.15 + Math.random() * 0.45,
                speed: 0.005 + Math.random() * 0.015,
                size: 1 + Math.random() * 3,
                alpha: 0.3 + Math.random() * 0.7,
                color: this.getParticleColor(Math.random())
            });
        }
    }

    getParticleColor(t) {
        const colors = [
            [59, 130, 246],
            [6, 182, 212],
            [139, 92, 246],
            [16, 185, 129]
        ];
        const idx = Math.floor(t * colors.length);
        return colors[idx % colors.length];
    }

    update(score) {
        this.targetScore = score;
    }

    animate() {
        this.time += 0.016;

        const diff = this.targetScore - this.animatedScore;
        this.animatedScore += diff * 0.08;

        const scoreDiff = this.targetScore - this.score;
        if (Math.abs(scoreDiff) > 0.5) {
            this.score += scoreDiff * 0.1;
        }

        this.render();
        requestAnimationFrame(() => this.animate());
    }

    render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const cx = w / 2;
        const cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.5);
        gradient.addColorStop(0, 'rgba(10, 14, 26, 0)');
        gradient.addColorStop(1, 'rgba(10, 14, 26, 0.8)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);

        const scoreNorm = this.score / 100;
        const baseRadius = Math.min(w, h) * 0.18;
        const pulseAmount = 1 + scoreNorm * 0.3 + Math.sin(this.time * 2) * 0.02;

        ctx.save();
        ctx.globalAlpha = 0.1 + scoreNorm * 0.2;
        const outerGlow = ctx.createRadialGradient(cx, cy, baseRadius * pulseAmount * 0.5, cx, cy, baseRadius * pulseAmount * 2);
        outerGlow.addColorStop(0, `rgba(${this.getScoreColor(scoreNorm)}, 0.4)`);
        outerGlow.addColorStop(1, 'rgba(10, 14, 26, 0)');
        ctx.fillStyle = outerGlow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        for (const ring of this.rings) {
            this.drawRing(cx, cy, baseRadius * ring.radius * pulseAmount, ring, scoreNorm);
        }

        this.drawCore(cx, cy, baseRadius * 0.4 * pulseAmount, scoreNorm);

        for (const particle of this.particles) {
            this.drawParticle(cx, cy, baseRadius, particle, scoreNorm);
        }

        this.drawWave(cx, cy, baseRadius * 1.5, scoreNorm);
    }

    drawRing(cx, cy, radius, ring, scoreNorm) {
        const ctx = this.ctx;
        const segments = 64;
        const time = this.time * ring.speed;

        ctx.save();

        const alpha = 0.3 + scoreNorm * 0.4;
        ctx.globalAlpha = alpha;

        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            const wobble = Math.sin(angle * 4 + time) * 8 * scoreNorm;
            const noise = Math.sin(angle * 8 + time * 2) * 4 * scoreNorm * 0.5;
            const r = radius + wobble + noise;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.closePath();

        const gradient = ctx.createRadialGradient(cx, cy, radius * 0.8, cx, cy, radius * 1.2);
        const color = ring.color;
        gradient.addColorStop(0, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);
        gradient.addColorStop(0.5, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${0.5 + scoreNorm * 0.3})`);
        gradient.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);

        ctx.strokeStyle = gradient;
        ctx.lineWidth = ring.width + scoreNorm * 2;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.shadowColor = `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0.8)`;
        ctx.shadowBlur = 15 + scoreNorm * 20;
        ctx.stroke();

        ctx.restore();
    }

    drawCore(cx, cy, radius, scoreNorm) {
        const ctx = this.ctx;
        const color = this.getScoreColor(scoreNorm);

        ctx.save();

        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        gradient.addColorStop(0, `rgba(${color}, 0.9)`);
        gradient.addColorStop(0.5, `rgba(${color}, 0.3)`);
        gradient.addColorStop(1, 'rgba(10, 14, 26, 0)');

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${color}, ${0.5 + scoreNorm * 0.3})`;
        ctx.lineWidth = 2;
        ctx.shadowColor = `rgba(${color}, 0.8)`;
        ctx.shadowBlur = 20 + scoreNorm * 30;
        ctx.stroke();

        ctx.restore();
    }

    drawParticle(cx, cy, baseRadius, particle, scoreNorm) {
        const ctx = this.ctx;

        particle.angle += particle.speed * (0.5 + scoreNorm);
        const r = baseRadius * particle.radius;
        const x = cx + Math.cos(particle.angle) * r;
        const y = cy + Math.sin(particle.angle) * r;
        const size = particle.size * (1 + scoreNorm * 0.5);

        ctx.save();
        ctx.globalAlpha = particle.alpha * (0.5 + scoreNorm * 0.5);
        ctx.fillStyle = `rgba(${particle.color[0]}, ${particle.color[1]}, ${particle.color[2]}, 1)`;
        ctx.shadowColor = `rgba(${particle.color[0]}, ${particle.color[1]}, ${particle.color[2]}, 0.8)`;
        ctx.shadowBlur = 10;

        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    drawWave(cx, cy, radius, scoreNorm) {
        const ctx = this.ctx;
        const waves = 3;
        const time = this.time;

        ctx.save();
        ctx.globalAlpha = 0.3 + scoreNorm * 0.3;

        for (let w = 0; w < waves; w++) {
            const waveOffset = (time * 0.5 + w * 0.3) % 1;
            const waveRadius = radius * (0.3 + waveOffset * 0.7);

            ctx.beginPath();
            ctx.arc(cx, cy, waveRadius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${this.getScoreColor(scoreNorm)}, ${(1 - waveOffset) * 0.5})`;
            ctx.lineWidth = 2 * (1 - waveOffset);
            ctx.stroke();
        }

        ctx.restore();
    }

    getScoreColor(scoreNorm) {
        if (scoreNorm < 0.3) {
            return '239, 68, 68';
        } else if (scoreNorm < 0.6) {
            return '245, 158, 11';
        } else if (scoreNorm < 0.85) {
            return '59, 130, 246';
        } else {
            return '16, 185, 129';
        }
    }
}
