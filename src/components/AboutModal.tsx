import React from 'react';
import { X } from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md bg-[#0f1922] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display font-bold text-lg text-white">About BLS</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl hover:bg-white/10 text-stone-300 flex items-center justify-center"
            aria-label="Close About"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-stone-300 max-h-[70vh] overflow-y-auto leading-relaxed">
          <p>
            <strong className="text-white">Bangladesh Life Simulator (BLS)</strong> is a mobile-first
            3D open-world life simulation game spanning a ~3.2km × 3.2km Greater Dhaka map across{' '}
            <strong className="text-teal-300">
              Mirpur 1–14, Uttara (Sectors 1–18), Airport Area, Gulshan & Banani, Badda & Rampura,
              Farmgate & Tejgaon, Agargaon & Shewrapara, Mohammadpur, Dhanmondi, Motijheel & Paltan,
              Khilgaon, Puran Dhaka, Jatrabari & Sadarghat
            </strong>
            .
          </p>

          <div className="p-3.5 rounded-xl bg-[#15222d] border border-white/10 space-y-1.5 text-xs">
            <div className="font-semibold text-white">City & Gameplay Features</div>
            <div>· Careers: Rickshaw Puller, Bus Driver, or Businessman (Menu Choice)</div>
            <div>· Dynamic Weather System: Sunny, Dhaka Fog & Monsoon Rain + Day/Night</div>
            <div>· Board & ride the MRT-6 Metro Rail across 8 Dhaka stations</div>
            <div>· Live CNGs, Dhaka City Buses & Rickshaws on every street city-wide</div>
            <div>· Minecraft-style Directional Render Distance (1–10 Chunks) + LOD</div>
            <div>· 1st, 2nd & 3rd Person Cameras + Low-Graphics 3GB RAM Default</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#15222d] border border-white/10 space-y-1.5 text-xs">
            <div className="font-semibold text-white">Controls</div>
            <div>
              <strong>Mobile Touch:</strong> Left joystick to walk/steer, drag screen to look, tap
              Ride/Drive, Metro, Smash, Horn/Jump, or Interact on the right.
            </div>
            <div>
              <strong>Keyboard & Mouse:</strong> WASD/Arrows move or drive, Shift sprint, Space
              jump/horn, R enter/exit any vehicle, M board/exit Metro, V switch camera (1st/2nd/3rd),
              F smash props, E interact, Esc pause.
            </div>
          </div>

          <p className="text-xs text-stone-400">
            Built with React, Three.js, and TypeScript using chunked directional culling, low-poly
            procedural geometry, capped DPR, and Low/Medium/High quality presets for 3GB RAM Android
            devices.
          </p>
        </div>

        <div className="p-4 border-t border-white/10 bg-[#091016]">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
