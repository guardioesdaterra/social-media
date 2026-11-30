<template>
  <section class="eg-card overflow-hidden">
    <!-- Header -->
    <div class="flex items-center justify-between gap-2 border-b border-[var(--eg-border)] px-3 py-2.5">
      <div class="min-w-0">
        <h2 class="truncate text-sm font-semibold text-white">Topics</h2>
        <p class="text-[10px] text-zinc-500">
          {{ ordered.length }} topic{{ ordered.length === 1 ? '' : 's' }} · #1 = top priority
        </p>
      </div>
      <button
        class="eg-btn-ghost shrink-0 whitespace-nowrap !px-2 !py-1.5 text-[10px]"
        :class="{ 'bg-white/10': form?.mode === 'create' }"
        @click="toggleCreate"
      >
        {{ form?.mode === 'create' ? 'Cancel' : '+ New topic' }}
      </button>
    </div>

    <div class="space-y-2 p-3">
      <!-- Create / rename form -->
      <form
        v-if="form"
        class="space-y-2 rounded-lg border border-[var(--eg-border)] bg-white/[0.03] p-2.5"
        @submit.prevent="submitForm"
      >
        <div>
          <label class="eg-field-label !mb-1" for="tp-label">Label</label>
          <input
            id="tp-label"
            v-model.trim="form.label"
            class="eg-glass-input w-full !py-1.5 text-xs"
            placeholder="e.g. Climate Action"
            autocomplete="off"
            @keydown.esc.prevent="form = null"
          />
        </div>

        <div class="flex items-end gap-2">
          <div class="w-16 shrink-0">
            <label class="eg-field-label !mb-1" for="tp-emoji">Emoji</label>
            <input
              id="tp-emoji"
              v-model.trim="form.emoji"
              class="eg-glass-input w-full !py-1.5 text-center text-xs"
              maxlength="4"
              placeholder="🌍"
            />
          </div>
          <div class="min-w-0 flex-1">
            <label class="eg-field-label !mb-1" for="tp-color">Color</label>
            <div class="flex items-center gap-1.5">
              <input
                v-model="form.color"
                type="color"
                class="h-7 w-7 shrink-0 cursor-pointer rounded border border-white/10 bg-transparent p-0"
                aria-label="Topic color"
              />
              <input
                id="tp-color"
                v-model.trim="form.color"
                class="eg-glass-input min-w-0 w-full !py-1.5 font-mono text-[11px]"
                placeholder="#22C55E"
              />
            </div>
          </div>
        </div>

        <div>
          <label class="eg-field-label !mb-1" for="tp-desc">Description</label>
          <input
            id="tp-desc"
            v-model.trim="form.description"
            class="eg-glass-input w-full !py-1.5 text-xs"
            placeholder="Short line shown under the label"
          />
        </div>

        <p v-if="form.key" class="text-[10px] text-zinc-600">
          key: <span class="font-mono">{{ form.key }}</span>
        </p>
        <p v-if="formError" class="text-[10px] text-red-300">{{ formError }}</p>

        <div class="flex items-center justify-end gap-2">
          <button type="button" class="eg-btn-ghost !px-2.5 !py-1 text-[11px]" @click="form = null">
            Cancel
          </button>
          <button type="submit" class="eg-btn-primary !px-2.5 !py-1 text-[11px]">
            {{ form.mode === 'create' ? 'Add topic' : 'Save changes' }}
          </button>
        </div>
      </form>

      <p
        v-if="ordered.length === 0 && !form"
        class="rounded-xl border border-[var(--eg-border)] bg-white/[0.02] p-4 text-center text-xs text-zinc-500"
      >
        No topics yet — use “+ New topic” to create the first one.
      </p>

      <!-- Single priority-ordered list -->
      <div
        v-for="(t, i) in ordered"
        :key="t.key"
        class="flex items-center gap-2 rounded-lg bg-white/[0.02] p-2"
      >
        <span
          class="w-6 shrink-0 text-center text-[10px] font-bold tabular-nums"
          :class="i < 3 ? 'text-[var(--eg-accent)]' : 'text-zinc-500'"
          :title="`Priority #${i + 1}`"
        >
          #{{ i + 1 }}
        </span>

        <span class="shrink-0 text-lg leading-none" aria-hidden="true">{{ t.emoji }}</span>

        <div class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium text-white" :title="t.label">{{ t.label }}</span>
          <p v-if="t.description" class="truncate text-[10px] text-zinc-500" :title="t.description">
            {{ t.description }}
          </p>
          <p v-if="countOf(t.key)" class="text-[9px] text-zinc-600">
            used by {{ countOf(t.key) }} post{{ countOf(t.key) === 1 ? '' : 's' }}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            class="eg-btn-ghost !px-1.5 !py-1 text-[10px] text-zinc-400 hover:text-white disabled:opacity-30"
            :disabled="i === 0"
            aria-label="Move up"
            title="Raise priority"
            @click="move(i, -1)"
          >
            ▲
          </button>
          <button
            class="eg-btn-ghost !px-1.5 !py-1 text-[10px] text-zinc-400 hover:text-white disabled:opacity-30"
            :disabled="i === ordered.length - 1"
            aria-label="Move down"
            title="Lower priority"
            @click="move(i, 1)"
          >
            ▼
          </button>
          <button
            class="eg-btn-ghost !px-1.5 !py-1 text-[10px] text-zinc-400 hover:text-white"
            aria-label="Rename topic"
            title="Rename / edit"
            @click="startEdit(t)"
          >
            ✎
          </button>
          <button
            v-if="countOf(t.key) === 0"
            class="eg-btn-ghost !px-1.5 !py-1 text-[10px] text-red-400 hover:text-red-300"
            aria-label="Delete topic"
            title="Delete topic"
            @click="remove(t)"
          >
            ✕
          </button>
          <button
            v-else
            class="eg-btn-ghost cursor-not-allowed !px-1.5 !py-1 text-[10px] text-zinc-600"
            aria-disabled="true"
            :title="`Used by ${countOf(t.key)} post(s) — re-link them first`"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Topic } from '~/lib/types'
import { computed, ref } from 'vue'

const props = defineProps<{
  topics: readonly Topic[]
  /** topic key → number of posts linked to it (blocks deletion). */
  postCounts?: Record<string, number>
}>()

const emit = defineEmits<{
  save: [topic: Topic]
  delete: [key: string]
  reorder: [items: { key: string; sort: number }[]]
}>()

interface TopicForm {
  mode: 'create' | 'edit'
  key: string
  label: string
  description: string
  color: string
  emoji: string
  sort: number
  needs_attention: boolean
  attention_rank: number | null
}

const form = ref<TopicForm | null>(null)
const formError = ref('')

/** One merged list: every topic in priority order (same order as the calendar). */
const ordered = computed(() =>
  [...props.topics].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label)),
)

function countOf(key: string): number {
  return props.postCounts?.[key] ?? 0
}

/** Swap two rows and persist the new priority order for the whole list. */
function move(index: number, delta: number): void {
  const list = [...ordered.value]
  const to = index + delta
  if (to < 0 || to >= list.length) return
  const [moved] = list.splice(index, 1)
  if (!moved) return
  list.splice(to, 0, moved)
  emit(
    'reorder',
    list.map((t, i) => ({ key: t.key, sort: i + 1 })),
  )
}

function toggleCreate(): void {
  if (form.value?.mode === 'create') {
    form.value = null
    return
  }
  formError.value = ''
  form.value = {
    mode: 'create',
    key: '',
    label: '',
    description: '',
    color: '#22C55E',
    emoji: '•',
    sort: (props.topics.reduce((max, t) => Math.max(max, t.sort), 0) || 0) + 1,
    needs_attention: false,
    attention_rank: null,
  }
}

function startEdit(topic: Topic): void {
  formError.value = ''
  form.value = {
    mode: 'edit',
    key: topic.key,
    label: topic.label,
    description: topic.description ?? '',
    color: topic.color,
    emoji: topic.emoji,
    sort: topic.sort,
    needs_attention: topic.needs_attention,
    attention_rank: topic.attention_rank,
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

function submitForm(): void {
  const f = form.value
  if (!f) return

  if (!f.label) {
    formError.value = 'A label is required.'
    return
  }

  const key = f.key || slugify(f.label)
  if (!key) {
    formError.value = 'Could not derive a key from that label — add a word with letters or digits.'
    return
  }
  if (f.mode === 'create' && props.topics.some((t) => t.key === key)) {
    formError.value = 'A topic with that key already exists.'
    return
  }

  emit('save', {
    key,
    label: f.label,
    description: f.description,
    color: /^#[0-9a-fA-F]{6}$/.test(f.color) ? f.color : '#22C55E',
    emoji: f.emoji || '•',
    sort: f.sort,
    needs_attention: f.needs_attention,
    attention_rank: f.attention_rank,
  })
  form.value = null
  formError.value = ''
}

function remove(topic: Topic): void {
  if (countOf(topic.key) > 0) return
  if (!window.confirm(`Delete “${topic.label}”? This cannot be undone.`)) return
  emit('delete', topic.key)
}
</script>
