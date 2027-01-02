<script lang="ts" setup>
/* 在线表单预置组件：签名板（Canvas 手写，输出 dataURL 字符串） */
import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { ElButton } from 'element-plus';

const props = withDefaults(
  defineProps<{
    backgroundColor?: string;
    disabled?: boolean;
    height?: number;
    modelValue?: string;
    penColor?: string;
  }>(),
  {
    backgroundColor: '#ffffff',
    disabled: false,
    height: 140,
    modelValue: '',
    penColor: '#303133',
  },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const canvasRef = ref<HTMLCanvasElement>();
const cssWidth = ref(320);
const drawing = ref(false);
const hasImage = computed(
  () =>
    typeof props.modelValue === 'string' &&
    props.modelValue.startsWith('data:image'),
);

function context(): CanvasRenderingContext2D | null {
  return canvasRef.value?.getContext('2d') ?? null;
}

function fillBackground(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = props.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, cssWidth.value, props.height);
  ctx.restore();
}

function drawStoredImage() {
  const ctx = context();
  if (!ctx) return;
  fillBackground(ctx);
  if (!hasImage.value) return;
  const img = new Image();
  img.addEventListener('load', () => {
    ctx.drawImage(img, 0, 0, cssWidth.value, props.height);
  });
  img.src = props.modelValue as string;
}

async function setupCanvas(keepValue = true) {
  await nextTick();
  const canvas = canvasRef.value;
  if (!canvas) return;
  const width = Math.max(160, canvas.parentElement?.clientWidth || 320);
  const dpr = window.devicePixelRatio || 1;
  cssWidth.value = width;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(props.height * dpr);
  canvas.style.width = '100%';
  canvas.style.height = `${props.height}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (keepValue) drawStoredImage();
  else {
    fillBackground(ctx);
    emit('update:modelValue', '');
  }
}

function pointOf(event: PointerEvent) {
  const rect = canvasRef.value?.getBoundingClientRect();
  return {
    x: event.clientX - (rect?.left ?? 0),
    y: event.clientY - (rect?.top ?? 0),
  };
}

function onPointerDown(event: PointerEvent) {
  if (props.disabled) return;
  const ctx = context();
  const canvas = canvasRef.value;
  if (!ctx || !canvas) return;
  drawing.value = true;
  canvas.setPointerCapture?.(event.pointerId);
  const p = pointOf(event);
  ctx.strokeStyle = props.penColor || '#303133';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + 0.01, p.y);
  ctx.stroke();
}

function onPointerMove(event: PointerEvent) {
  if (!drawing.value || props.disabled) return;
  const ctx = context();
  if (!ctx) return;
  const p = pointOf(event);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

function onPointerUp(event: PointerEvent) {
  if (!drawing.value) return;
  drawing.value = false;
  canvasRef.value?.releasePointerCapture?.(event.pointerId);
  emit('update:modelValue', canvasRef.value?.toDataURL('image/png') ?? '');
}

function clear() {
  if (props.disabled) return;
  const ctx = context();
  if (!ctx) return;
  fillBackground(ctx);
  emit('update:modelValue', '');
}

onMounted(() => {
  if (!props.disabled) void setupCanvas();
});

watch(
  () => props.disabled,
  (disabled) => {
    if (!disabled) void setupCanvas(true);
  },
);

watch(
  () => props.modelValue,
  () => {
    if (!props.disabled && !drawing.value) drawStoredImage();
  },
);

watch(
  () => props.height,
  () => {
    if (!props.disabled) void setupCanvas(true);
  },
);

watch(
  () => props.backgroundColor,
  () => {
    if (!props.disabled) drawStoredImage();
  },
);
</script>

<template>
  <div class="preset-signature">
    <template v-if="disabled">
      <img
        v-if="hasImage"
        :src="modelValue"
        class="preset-signature__img"
        :style="{ height: `${height}px` }"
        alt="签名"
      />
      <div
        v-else
        class="preset-signature__placeholder"
        :style="{ height: `${height}px` }"
      >
        未签名
      </div>
    </template>
    <template v-else>
      <canvas
        ref="canvasRef"
        class="preset-signature__canvas"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      ></canvas>
      <div class="preset-signature__bar">
        <span class="preset-signature__tip">在框内手写签名</span>
        <ElButton size="small" text type="primary" @click="clear">
          清空重签
        </ElButton>
      </div>
    </template>
  </div>
</template>

<style scoped>
.preset-signature {
  width: 100%;
  overflow: hidden;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
}

.preset-signature__canvas {
  display: block;
  width: 100%;
  touch-action: none;
  cursor: crosshair;
}

.preset-signature__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
}

.preset-signature__img {
  display: block;
  width: 100%;
  object-fit: contain;
}

.preset-signature__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-lighter);
}
</style>
