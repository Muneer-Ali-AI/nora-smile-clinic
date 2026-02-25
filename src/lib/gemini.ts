import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";

export class GeminiLiveSession {
  private ai: GoogleGenAI;
  private sessionPromise: Promise<any> | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private nextPlayTime: number = 0;

  public onConnect?: () => void;
  public onDisconnect?: () => void;
  public onError?: (err: any) => void;
  public onMessage?: (msg: LiveServerMessage) => void;

  constructor(
    apiKey: string,
    private systemInstruction: string,
  ) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect() {
    try {
      this.audioContext = new AudioContext({ sampleRate: 16000 });
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      const source = this.audioContext.createMediaStreamSource(
        this.mediaStream,
      );
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);

      this.sessionPromise = this.ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-09-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
          systemInstruction: this.systemInstruction,
        },
        callbacks: {
          onopen: () => {
            this.onConnect?.();
            this.processor!.onaudioprocess = (e) => {
              const channelData = e.inputBuffer.getChannelData(0);
              const pcm16 = new Int16Array(channelData.length);
              for (let i = 0; i < channelData.length; i++) {
                let s = Math.max(-1, Math.min(1, channelData[i]));
                pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
              }
              const buffer = new Uint8Array(pcm16.buffer);
              let binary = "";
              for (let i = 0; i < buffer.byteLength; i++) {
                binary += String.fromCharCode(buffer[i]);
              }
              const base64 = btoa(binary);

              this.sessionPromise?.then((session) => {
                session.sendRealtimeInput({
                  media: { data: base64, mimeType: "audio/pcm;rate=16000" },
                });
              });
            };
          },
          onmessage: (message: LiveServerMessage) => {
            this.onMessage?.(message);

            if (message.serverContent?.interrupted) {
              this.activeSources.forEach((s) => {
                try {
                  s.stop();
                } catch (e) {}
              });
              this.activeSources = [];
              if (this.audioContext) {
                this.nextPlayTime = this.audioContext.currentTime;
              }
            }

            const base64Audio =
              message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && this.audioContext) {
              const binary = atob(base64Audio);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
              }
              const pcm16 = new Int16Array(bytes.buffer);
              const float32 = new Float32Array(pcm16.length);
              for (let i = 0; i < pcm16.length; i++) {
                float32[i] = pcm16[i] / 0x8000;
              }

              const audioBuffer = this.audioContext.createBuffer(
                1,
                float32.length,
                24000,
              );
              audioBuffer.getChannelData(0).set(float32);

              const playSource = this.audioContext.createBufferSource();
              playSource.buffer = audioBuffer;
              playSource.connect(this.audioContext.destination);

              if (this.nextPlayTime < this.audioContext.currentTime) {
                this.nextPlayTime = this.audioContext.currentTime;
              }

              playSource.start(this.nextPlayTime);
              this.nextPlayTime += audioBuffer.duration;

              this.activeSources.push(playSource);
              playSource.onended = () => {
                this.activeSources = this.activeSources.filter(
                  (s) => s !== playSource,
                );
              };
            }
          },
          onclose: () => {
            this.disconnect();
          },
          onerror: (err) => {
            this.onError?.(err);
            this.disconnect();
          },
        },
      });
    } catch (err: any) {
      this.onError?.(err);
      this.disconnect();
    }
  }

  disconnect() {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.activeSources.forEach((s) => {
      try {
        s.stop();
      } catch (e) {}
    });
    this.activeSources = [];

    if (this.sessionPromise) {
      this.sessionPromise.then((session) => {
        try {
          session.close();
        } catch (e) {}
      });
      this.sessionPromise = null;
    }

    this.onDisconnect?.();
  }
}
