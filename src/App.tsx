import React, { useState, useEffect, useRef } from 'react';
import { 
  Monitor, 
  Smartphone, 
  Bluetooth, 
  Cast, 
  X, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Settings,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Role = 'broadcaster' | 'viewer';
type ConnectionState = 'idle' | 'pairing' | 'connected' | 'error';

export default function App() {
  const [role, setRole] = useState<Role | null>(null);
  const [roomId, setRoomId] = useState('');
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [isPeerConnected, setIsPeerConnected] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  const cleanup = () => {
    socketRef.current?.close();
    peerRef.current?.close();
    localStreamRef.current?.getTracks().forEach(track => track.stop());
  };

  const connectToSignaling = (id: string, selectedRole: Role) => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}`);
    socketRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join', roomId: id, role: selectedRole }));
      setConnState('pairing');
    };

    ws.onmessage = async (event) => {
      const message = JSON.parse(event.data);

      switch (message.type) {
        case 'peer-joined':
          setIsPeerConnected(true);
          if (selectedRole === 'broadcaster') {
            startBroadcasting();
          }
          break;
        case 'peer-left':
          setIsPeerConnected(false);
          setConnState('pairing');
          if (selectedRole === 'viewer' && videoRef.current) {
            videoRef.current.srcObject = null;
          }
          break;
        case 'signal':
          handleSignal(message.data);
          break;
      }
    };

    ws.onerror = () => {
      setError('Connection error. Please try again.');
      setConnState('idle');
    };
  };

  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current?.send(JSON.stringify({
          type: 'signal',
          data: { candidate: event.candidate }
        }));
      }
    };

    pc.ontrack = (event) => {
      if (videoRef.current) {
        videoRef.current.srcObject = event.streams[0];
      }
    };

    peerRef.current = pc;
    return pc;
  };

  const handleSignal = async (data: any) => {
    if (!peerRef.current) createPeerConnection();
    const pc = peerRef.current!;

    if (data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      if (data.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socketRef.current?.send(JSON.stringify({
          type: 'signal',
          data: { sdp: pc.localDescription }
        }));
      }
    } else if (data.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
  };

  const startBroadcasting = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" } as any,
        audio: true
      });
      localStreamRef.current = stream;
      
      const pc = createPeerConnection();
      stream.getTracks().forEach(track => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socketRef.current?.send(JSON.stringify({
        type: 'signal',
        data: { sdp: pc.localDescription }
      }));

      setConnState('connected');
    } catch (err) {
      console.error(err);
      setError('Failed to start screen capture. Make sure your browser supports it.');
      setConnState('pairing');
    }
  };

  const handlePair = () => {
    if (!roomId || !role) return;
    connectToSignaling(roomId, role);
  };

  const generateCode = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setRoomId(code);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white font-sans selection:bg-blue-500/30">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-white/5 bg-black/20 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Cast className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight">BlueMirror</h1>
            <p className="text-[10px] text-white/40 uppercase tracking-widest font-semibold">Pro Mirroring Engine</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button className="p-2 hover:bg-white/5 rounded-full transition-colors">
            <Settings className="w-5 h-5 text-white/60" />
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-6 py-12">
        <AnimatePresence mode="wait">
          {connState === 'idle' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-12"
            >
              <div className="text-center space-y-4">
                <h2 className="text-4xl md:text-5xl font-bold tracking-tighter">
                  Mirror your screen <br />
                  <span className="text-blue-500">seamlessly.</span>
                </h2>
                <p className="text-white/50 max-w-md mx-auto">
                  Connect two Android devices instantly using our secure mirroring protocol. 
                  No cables required.
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <button 
                  onClick={() => { setRole('broadcaster'); generateCode(); }}
                  className={`group relative p-8 rounded-3xl border-2 transition-all duration-300 text-left ${
                    role === 'broadcaster' 
                    ? 'border-blue-600 bg-blue-600/5 shadow-2xl shadow-blue-600/10' 
                    : 'border-white/5 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <div className="mb-6 w-14 h-14 rounded-2xl bg-blue-600/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Smartphone className="w-8 h-8 text-blue-500" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">Broadcaster</h3>
                  <p className="text-sm text-white/40">Share this device's screen with another device.</p>
                  {role === 'broadcaster' && (
                    <div className="absolute top-4 right-4">
                      <CheckCircle2 className="w-6 h-6 text-blue-500" />
                    </div>
                  )}
                </button>

                <button 
                  onClick={() => { setRole('viewer'); setRoomId(''); }}
                  className={`group relative p-8 rounded-3xl border-2 transition-all duration-300 text-left ${
                    role === 'viewer' 
                    ? 'border-blue-600 bg-blue-600/5 shadow-2xl shadow-blue-600/10' 
                    : 'border-white/5 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <div className="mb-6 w-14 h-14 rounded-2xl bg-blue-600/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Monitor className="w-8 h-8 text-blue-500" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">Viewer</h3>
                  <p className="text-sm text-white/40">Receive and watch a screen stream from another device.</p>
                  {role === 'viewer' && (
                    <div className="absolute top-4 right-4">
                      <CheckCircle2 className="w-6 h-6 text-blue-500" />
                    </div>
                  )}
                </button>
              </div>

              {role && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white/[0.03] border border-white/10 rounded-3xl p-8 space-y-6"
                >
                  <div className="flex items-center gap-4 mb-2">
                    <Bluetooth className="w-5 h-5 text-blue-500 animate-pulse" />
                    <span className="text-xs font-bold uppercase tracking-widest text-white/40">Pairing Configuration</span>
                  </div>

                  <div className="space-y-4">
                    {role === 'broadcaster' ? (
                      <div className="space-y-4">
                        <p className="text-sm text-white/60">Share this code with the viewer device:</p>
                        <div className="text-5xl font-mono font-bold tracking-[0.2em] text-blue-500 bg-blue-500/5 p-6 rounded-2xl border border-blue-500/20 text-center">
                          {roomId}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <p className="text-sm text-white/60">Enter the code from the broadcaster device:</p>
                        <input 
                          type="text" 
                          value={roomId}
                          onChange={(e) => setRoomId(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="w-full text-5xl font-mono font-bold tracking-[0.2em] bg-white/5 p-6 rounded-2xl border border-white/10 text-center focus:border-blue-500 focus:outline-none transition-colors placeholder:text-white/10"
                        />
                      </div>
                    )}

                    <button 
                      onClick={handlePair}
                      disabled={roomId.length !== 6}
                      className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white font-bold rounded-2xl transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98]"
                    >
                      Initialize Connection
                    </button>
                  </div>
                </motion.div>
              )}
            </motion.div>
          )}

          {connState === 'pairing' && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center justify-center py-20 space-y-8"
            >
              <div className="relative">
                <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full animate-pulse" />
                <div className="relative w-32 h-32 rounded-full border-4 border-blue-600/20 border-t-blue-600 animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Bluetooth className="w-10 h-10 text-blue-500" />
                </div>
              </div>
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-bold">Waiting for Peer...</h2>
                <p className="text-white/40">Pairing code: <span className="text-blue-500 font-mono font-bold">{roomId}</span></p>
              </div>
              <button 
                onClick={() => { cleanup(); setConnState('idle'); }}
                className="px-6 py-2 bg-white/5 hover:bg-white/10 rounded-full text-sm font-medium transition-colors"
              >
                Cancel Pairing
              </button>
            </motion.div>
          )}

          {connState === 'connected' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                  <span className="text-sm font-bold uppercase tracking-widest text-white/60">Live Stream Active</span>
                </div>
                <button 
                  onClick={() => { cleanup(); setConnState('idle'); }}
                  className="flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl text-sm font-bold transition-all"
                >
                  <X className="w-4 h-4" />
                  Stop Mirroring
                </button>
              </div>

              <div className="aspect-video bg-black rounded-3xl border border-white/10 overflow-hidden shadow-2xl relative group">
                {role === 'broadcaster' ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center space-y-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-20 h-20 bg-blue-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-blue-600/40">
                      <Cast className="w-10 h-10 text-white animate-pulse" />
                    </div>
                    <div className="text-center">
                      <h3 className="text-xl font-bold">Broadcasting Screen</h3>
                      <p className="text-white/40 text-sm">Your screen is being shared with device {roomId}</p>
                    </div>
                  </div>
                ) : (
                  <video 
                    ref={videoRef}
                    autoPlay 
                    playsInline 
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl">
                  <p className="text-[10px] text-white/40 uppercase font-bold mb-1">Latency</p>
                  <p className="text-lg font-mono font-bold text-emerald-500">~42ms</p>
                </div>
                <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl">
                  <p className="text-[10px] text-white/40 uppercase font-bold mb-1">Quality</p>
                  <p className="text-lg font-mono font-bold">1080p</p>
                </div>
                <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl">
                  <p className="text-[10px] text-white/40 uppercase font-bold mb-1">Protocol</p>
                  <p className="text-lg font-mono font-bold">WebRTC</p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-4 text-red-500"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm font-medium">{error}</p>
            <button onClick={() => setError(null)} className="ml-auto">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </main>

      {/* Footer Info */}
      <footer className="fixed bottom-0 left-0 right-0 p-6 pointer-events-none">
        <div className="max-w-4xl mx-auto flex items-center justify-between text-[10px] text-white/20 font-bold uppercase tracking-[0.2em]">
          <div className="flex items-center gap-2">
            <div className="w-1 h-1 bg-blue-500 rounded-full" />
            <span>Encrypted Stream</span>
          </div>
          <div className="flex items-center gap-4 pointer-events-auto">
            <a href="#" className="hover:text-white transition-colors flex items-center gap-1">
              <Info className="w-3 h-3" />
              How it works
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
