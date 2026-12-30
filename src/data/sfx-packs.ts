export interface SfxPackItem {
  id: string;
  name: string;
  durationSec: number;
}

export interface SfxPack {
  id: string;
  name: string;
  count: number;
  samples: SfxPackItem[];
}

function makeSamples(prefix: string, names: string[]): SfxPackItem[] {
  return names.map((name, idx) => ({
    id: `${prefix}_${idx + 1}`,
    name,
    durationSec: Number((0.4 + ((idx * 7) % 18) * 0.15).toFixed(2)),
  }));
}

/**
 * All 27 empirically observed Raylight Audio DAW SFX Sound Packs (Stage S12 F-090).
 */
export const SFX_SOUND_PACKS: readonly SfxPack[] = [
  { id: 'motion-2', name: 'Motion sounds 2', count: 79, samples: makeSamples('m2', ['Smooth Sweep 01', 'Silk Whoosh 02', 'Elastic Snap 03', 'Glass Slide 04']) },
  { id: 'motion-1', name: 'Motion sounds 1', count: 50, samples: makeSamples('m1', ['Fast Swipe 01', 'Air Whip 02', 'Soft Reveal 03', 'Zoom Hit 04']) },
  { id: 'ui-essentials', name: 'UI Essentials', count: 32, samples: makeSamples('uie', ['Tap Subtle', 'Toggle On', 'Toggle Off', 'Notification Chime']) },
  { id: 'whooshes', name: 'Whooshes', count: 24, samples: makeSamples('wh', ['Cinematic Whoosh', 'Sub Pass By', 'Airy Transition', 'Tight Whip']) },
  { id: 'typing', name: 'Typing', count: 20, samples: makeSamples('typ', ['Mechanical Key 01', 'Laptop Burst', 'Spacebar Thock', 'Enter Click']) },
  { id: 'clicks', name: 'Clicks', count: 16, samples: makeSamples('clk', ['Crisp Click 01', 'Mouse Double', 'Dial Detent', 'Switch Tick']) },
  { id: 'impacts', name: 'Impacts', count: 15, samples: makeSamples('imp', ['Deep Sub Boom', 'Trailer Hit', 'Metallic Slam', 'Soft Thud']) },
  { id: 'pops', name: 'Pops', count: 12, samples: makeSamples('pop', ['Bubble Pop 01', 'Rubber Pluck', 'Card Appear', 'Badge Bloop']) },
  { id: 'glitches', name: 'Glitches', count: 9, samples: makeSamples('glt', ['Digital Stutter', 'Data Burst', 'VHS Tear', 'Static Zap']) },
  { id: 'ambience', name: 'Ambience', count: 8, samples: makeSamples('amb', ['Studio Room Tone', 'Night City Hum', 'Soft Rain', 'Warm Pad']) },
  { id: 'risers', name: 'Risers', count: 8, samples: makeSamples('ris', ['Tension Swell 2s', 'White Noise Lift', 'Synth Climb', 'Sub Riser']) },
  { id: 'ui-sounds', name: 'UI Sounds', count: 8, samples: makeSamples('uis', ['Success Bell', 'Error Thump', 'Hover Tick', 'Modal Open']) },
  { id: 'slides', name: 'Slides', count: 6, samples: makeSamples('sld', ['Card Drawer', 'Panel Glide', 'Silk Pull', 'Snap Slide']) },
  { id: 'foley', name: 'Foley & Tactile', count: 14, samples: makeSamples('fol', ['Paper Flip', 'Glass Clink', 'Fabric Brush']) },
  { id: 'bass-drops', name: 'Bass Drops', count: 10, samples: makeSamples('bdr', ['Sub Drop 80Hz', 'Cinematic Dive', 'Low Pulse']) },
  { id: 'camera', name: 'Camera & Shutter', count: 11, samples: makeSamples('cam', ['DSLR Shutter', 'Lens Focus', 'Film Wind']) },
  { id: 'swooshes', name: 'Swooshes', count: 13, samples: makeSamples('swo', ['Short Swoosh', 'Reverse Swish', 'Wind Arc']) },
  { id: 'chimes', name: 'Chimes & Bells', count: 9, samples: makeSamples('chm', ['Crystal Ping', 'Warm Marimba', 'Logo Sparkle']) },
  { id: 'transitions', name: 'Transitions', count: 16, samples: makeSamples('trn', ['Cut Zoom', 'Flash Sweep', 'Spin Blur']) },
  { id: 'tech-hud', name: 'Tech & HUD', count: 12, samples: makeSamples('hud', ['Radar Lock', 'Data Scan', 'Telemetry Beep']) },
  { id: 'percussion', name: 'Percussion Hits', count: 15, samples: makeSamples('prc', ['Rim Click', 'Snare Roll', 'Kick Punch']) },
  { id: 'cinematic', name: 'Cinematic Braams', count: 7, samples: makeSamples('cin', ['Brass Swell', 'Dark Horn', 'Epic Tail']) },
  { id: 'textures', name: 'Analog Textures', count: 8, samples: makeSamples('tex', ['Vinyl Crackle', 'Tape Hiss', 'Projector Hum']) },
  { id: 'alerts', name: 'Alerts & Pings', count: 10, samples: makeSamples('alr', ['Message Sent', 'Calendar Ping', 'Unlock Chime']) },
  { id: 'gestures', name: 'Mobile Gestures', count: 9, samples: makeSamples('ges', ['Swipe Left', 'Pull Refresh', 'Haptic Tap']) },
  { id: 'swells', name: 'Reverse Swells', count: 7, samples: makeSamples('swl', ['Reverse Cymbal', 'Piano Reverse', 'Glass Suck']) },
  { id: 'stingers', name: 'Logo Stingers', count: 6, samples: makeSamples('stg', ['Clean Resolve', 'Bright Chord', 'Subtle End']) },
] as const;
