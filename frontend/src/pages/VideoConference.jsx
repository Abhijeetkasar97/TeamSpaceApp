import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import Avatar from '../components/ui/Avatar';
import Badge from '../components/ui/Badge';

const VideoConference = () => {
  const { user } = useSelector((state) => state.auth);
  const [roomCode, setRoomCode] = useState('daily-standup');
  const [joined, setJoined] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Team Meetings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Start or join a team meeting room for quick standups and reviews.
          </p>
        </div>
        <Badge tone={joined ? 'emerald' : 'neutral'}>
          {joined ? `In Room: ${roomCode}` : 'Lobby'}
        </Badge>
      </div>

      {!joined ? (
        <div className="ts-card p-8 max-w-lg mx-auto text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center mx-auto">
            <Video className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Join Meeting Room</h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter a room name to share with teammates.
            </p>
          </div>
          <input
            type="text"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            placeholder="Room name..."
            className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-center"
          />
          <button
            type="button"
            onClick={() => setJoined(true)}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            Join Room
          </button>
        </div>
      ) : (
        <div className="ts-card p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="aspect-video rounded-2xl ts-surface-muted border border-indigo-500/30 flex flex-col items-center justify-center gap-3">
              <Avatar user={user} size="lg" showStatus />
              <div className="text-center">
                <p className="text-sm font-semibold">{user?.name} (You)</p>
                <p className="text-xs text-slate-500">
                  {isMicOn ? 'Mic Active' : 'Muted'} • {isCamOn ? 'Camera Ready' : 'Camera Off'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setIsMicOn(!isMicOn)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 text-white ${
                isMicOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {isMicOn ? 'Mute' : 'Unmute'}
            </button>

            <button
              type="button"
              onClick={() => setIsCamOn(!isCamOn)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 text-white ${
                isCamOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {isCamOn ? 'Stop Video' : 'Start Video'}
            </button>

            <button
              type="button"
              onClick={() => setJoined(false)}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <PhoneOff className="w-4 h-4" /> Leave Call
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoConference;
