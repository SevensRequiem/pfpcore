'use strict';

const state = { size: 1024, time: 0, playing: false, sel: null, layers: [], magnets: [] };
const brush = { color: '#57cbde', size: 60, hard: 0.5, flow: 1, tol: 0.2, tip: 0, smooth: 0, strength: 1, soft: 0.4, feather: 0, match: 0, sample: 0 };
const paint = { cv: document.createElement('canvas'), id: null, dirty: false };
paint.ctx = paint.cv.getContext('2d');
const giz = $('#giz');
const gctx = giz.getContext('2d');
let tool = 'move';
let stroke = null;
let drag = null;
let ptr = null;
let gdirty = true;
let busy = 0;
const assets = new Map();
const textCache = new Map();
const progs = new Map();
const hist = [];
let hi = -1;
let dirty = true;
let tsize = 0;
let lastAcc = null;

