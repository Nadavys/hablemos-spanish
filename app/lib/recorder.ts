// Push-to-talk recording. Each platform records in its own format (iOS Safari: mp4/AAC,
// Chrome: webm/Opus), so the recording is decoded and re-encoded as 16 kHz mono WAV,
// which every speech model accepts.

const TARGET_RATE = 16000;
export const MAX_RECORDING_MS = 60_000;

export class Recorder {
	private media: MediaRecorder | null = null;
	private stream: MediaStream | null = null;
	private chunks: Blob[] = [];

	async start(): Promise<void> {
		if (!navigator.mediaDevices?.getUserMedia) {
			throw new Error("This browser cannot record audio. Use HTTPS, or type instead.");
		}
		this.stream = await navigator.mediaDevices.getUserMedia({
			audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
		});
		this.chunks = [];
		this.media = new MediaRecorder(this.stream);
		this.media.ondataavailable = (e) => {
			if (e.data.size > 0) this.chunks.push(e.data);
		};
		this.media.start();
	}

	stop(): Promise<Blob> {
		const media = this.media;
		if (!media) return Promise.reject(new Error("Not recording"));
		return new Promise((resolve) => {
			media.onstop = () => {
				this.release();
				resolve(new Blob(this.chunks, { type: media.mimeType }));
			};
			media.stop();
		});
	}

	cancel(): void {
		if (this.media && this.media.state !== "inactive") {
			this.media.onstop = null;
			this.media.stop();
		}
		this.release();
	}

	private release(): void {
		this.stream?.getTracks().forEach((t) => t.stop());
		this.stream = null;
		this.media = null;
	}
}

export async function toWav(recording: Blob): Promise<{ wav: Blob; seconds: number }> {
	const ctx = new AudioContext();
	let decoded: AudioBuffer;
	try {
		decoded = await ctx.decodeAudioData(await recording.arrayBuffer());
	} finally {
		void ctx.close();
	}
	const length = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE));
	// A mono destination downmixes stereo input automatically.
	const offline = new OfflineAudioContext(1, length, TARGET_RATE);
	const source = offline.createBufferSource();
	source.buffer = decoded;
	source.connect(offline.destination);
	source.start();
	const rendered = await offline.startRendering();
	return { wav: encodeWav(rendered.getChannelData(0), TARGET_RATE), seconds: decoded.duration };
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
	const buffer = new ArrayBuffer(44 + samples.length * 2);
	const view = new DataView(buffer);
	const writeString = (offset: number, s: string) => {
		for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
	};
	writeString(0, "RIFF");
	view.setUint32(4, 36 + samples.length * 2, true);
	writeString(8, "WAVE");
	writeString(12, "fmt ");
	view.setUint32(16, 16, true); // PCM chunk size
	view.setUint16(20, 1, true); // PCM format
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true); // byte rate
	view.setUint16(32, 2, true); // block align
	view.setUint16(34, 16, true); // bits per sample
	writeString(36, "data");
	view.setUint32(40, samples.length * 2, true);
	let offset = 44;
	for (let i = 0; i < samples.length; i++, offset += 2) {
		const s = Math.max(-1, Math.min(1, samples[i]));
		view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	}
	return new Blob([buffer], { type: "audio/wav" });
}
