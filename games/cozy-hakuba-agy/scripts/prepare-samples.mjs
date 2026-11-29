import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SAMPLES_ROOT = path.resolve('../sample-sources');
const OUT_DIR = path.resolve('public/audio/samples');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CLEAN_DIR = path.join(SAMPLES_ROOT, 'guitar-clean/EGuitarFSBS-clean SFZ+FLAC-20260807/samples/bridge');
const JAZZ_DIR = path.join(SAMPLES_ROOT, 'guitar-jazz/EGuitarFSBS-jazz SFZ+FLAC-20260807/samples/bridge');
const BASS_DIR = path.join(SAMPLES_ROOT, 'bass-growly/Growlybass/sustain');
const DRUM_DIR = path.join(SAMPLES_ROOT, 'drums-gogodze/Gogodze_Phu_vol_II/Samples');

const jobs = [
  // Clean single-coil guitar (twinkly arpeggios & melodies)
  { src: path.join(CLEAN_DIR, 'A2_s2_01.flac'), out: 'clean_A2.m4a' },
  { src: path.join(CLEAN_DIR, 'D3_s3_01.flac'), out: 'clean_D3.m4a' },
  { src: path.join(CLEAN_DIR, 'G3_s4_01.flac'), out: 'clean_G3.m4a' },
  { src: path.join(CLEAN_DIR, 'B3_s5_01.flac'), out: 'clean_B3.m4a' },
  { src: path.join(CLEAN_DIR, 'E4_s6_01.flac'), out: 'clean_E4.m4a' },
  { src: path.join(CLEAN_DIR, 'G4_s6_01.flac'), out: 'clean_G4.m4a' },
  { src: path.join(CLEAN_DIR, 'B4_s6_01.flac'), out: 'clean_B4.m4a' },
  { src: path.join(CLEAN_DIR, 'D5_s6_01.flac'), out: 'clean_D5.m4a' },

  // Warm jazz electric guitar (dreamy maj7/add9 shoegaze chords)
  { src: path.join(JAZZ_DIR, 'E2_s1_soft_01.flac'), out: 'jazz_E2.m4a' },
  { src: path.join(JAZZ_DIR, 'A2_s2_soft_01.flac'), out: 'jazz_A2.m4a' },
  { src: path.join(JAZZ_DIR, 'D3_s3_soft_01.flac'), out: 'jazz_D3.m4a' },
  { src: path.join(JAZZ_DIR, 'G3_s4_soft_01.flac'), out: 'jazz_G3.m4a' },
  { src: path.join(JAZZ_DIR, 'B3_s5_soft_01.flac'), out: 'jazz_B3.m4a' },
  { src: path.join(JAZZ_DIR, 'E4_s6_soft_01.flac'), out: 'jazz_E4.m4a' },

  // Growly indie bass (melodic J-rock basslines)
  { src: path.join(BASS_DIR, 'e2_f_rr1.wav'), out: 'bass_E2.m4a' },
  { src: path.join(BASS_DIR, 'gb2_f_rr1.wav'), out: 'bass_Gb2.m4a' },
  { src: path.join(BASS_DIR, 'a2_f_rr1.wav'), out: 'bass_A2.m4a' },
  { src: path.join(BASS_DIR, 'c3_f_rr1.wav'), out: 'bass_C3.m4a' },
  { src: path.join(BASS_DIR, 'eb3_f_rr1.wav'), out: 'bass_Eb3.m4a' },
  { src: path.join(BASS_DIR, 'gb3_f_rr1.wav'), out: 'bass_Gb3.m4a' },
  { src: path.join(BASS_DIR, 'a3_f_rr1.wav'), out: 'bass_A3.m4a' },

  // Gogodze acoustic indie drums
  { src: path.join(DRUM_DIR, 'kick_mic/ks_vl3_rr1.wav'), out: 'drum_kick.m4a' },
  { src: path.join(DRUM_DIR, 'snare_mic/sc_vl3_rr1.wav'), out: 'drum_snare.m4a' },
  { src: path.join(DRUM_DIR, 'snare_mic/se_vl2_rr1.wav'), out: 'drum_ghost.m4a' },
  { src: path.join(DRUM_DIR, 'snare_mic/ss_vl2_rr1.wav'), out: 'drum_rim.m4a' },
  { src: path.join(DRUM_DIR, 'oh_mic/hc_vl2_rr1.wav'), out: 'drum_hat_c.m4a' },
  { src: path.join(DRUM_DIR, 'oh_mic/ho_vl2_rr1.wav'), out: 'drum_hat_o.m4a' },
  { src: path.join(DRUM_DIR, 'front_mic/tm_vl2_rr1.wav'), out: 'drum_tom.m4a' },
];

let totalBytes = 0;
for (const job of jobs) {
  if (!fs.existsSync(job.src)) {
    throw new Error(`Missing source sample: ${job.src}`);
  }
  const dest = path.join(OUT_DIR, job.out);
  execFileSync('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '128000', job.src, dest]);
  totalBytes += fs.statSync(dest).size;
}

// Collect license notices for attribution
const licenseFiles = [
  { name: 'EGuitarFSBS-clean', file: path.join(SAMPLES_ROOT, 'guitar-clean/EGuitarFSBS-clean SFZ+FLAC-20260807/LICENSE.txt') },
  { name: 'EGuitarFSBS-jazz', file: path.join(SAMPLES_ROOT, 'guitar-jazz/EGuitarFSBS-jazz SFZ+FLAC-20260807/LICENSE.txt') },
  { name: 'Growlybass', file: path.join(SAMPLES_ROOT, 'bass-growly/Growlybass/LICENSE') },
  { name: 'Gogodze_Phu_vol_II', file: path.join(SAMPLES_ROOT, 'drums-gogodze/Gogodze_Phu_vol_II/LICENSE') },
];

const licenseText = licenseFiles
  .map((l) => `=== ${l.name} ===\n${fs.existsSync(l.file) ? fs.readFileSync(l.file, 'utf8').trim() : 'See source library'}\n`)
  .join('\n');

fs.writeFileSync(path.resolve('public/audio/LICENSES.txt'), licenseText);
console.log(`Converted ${jobs.length} real instrument samples (${(totalBytes / 1024 / 1024).toFixed(2)} MB total) into public/audio/samples/`);
