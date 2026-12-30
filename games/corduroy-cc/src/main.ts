import Phaser from 'phaser';
import { installDebugApi } from './debug/api';
import { ShiftScene } from './scenes/ShiftScene';

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#0b1020',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, preserveDrawingBuffer: true },
  scene: [ShiftScene],
});
installDebugApi(game);
