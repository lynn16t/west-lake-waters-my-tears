import { SHELTER_SPOTS } from './shelters.js';

export const NOTES_KEY = 'west-lake-personal-notes-v1';
const sources = {
  'HIS-001': {
    title: '白居易《孤山寺遇雨》',
    edition: '《白氏长庆集》卷二十',
    poem: [
      '拂波云色重，洒叶雨声繁。', '水鹭双飞起，风荷一向翻。',
      '空濛连北岸，萧飒入东轩。', '或拟湖中宿，留船在寺门。',
    ],
    staging: '现代亭廊借景，非唐代遗构。入檐、收袖与望舟为场景演绎。诗中只说有留宿之意。',
    url: 'https://zh.wikisource.org/zh-hans/孤山寺遇雨',
  },
};

export function resolveNote(note, buildings = SHELTER_SPOTS) {
  const spot = buildings.find(item => item.id === note.buildingId);
  return { ...note, place: spot?.name ?? note.place, source: sources[note.sourceId] };
}

const fragments = {
  steps: '柱后传来脚步声。',
  entering: '他从柱后走入檐下。',
  sleeves: '他收起衣袖，望向湖面。',
  verse: '「拂波云色重，洒叶雨声繁。」',
  lake: '他静静望着湖面。',
  boat: '他朝寺门那边望舟。',
  fading: '身影渐渐隐去。',
};

export function rainNote(rainId, spot, seen = [], full = false, time = '日间') {
  const kind = !seen.length ? 'shelter-only' : full ? 'full' : 'midway';
  const arrivedLate = !seen.includes('entering') && seen.some(key => ['sleeves', 'verse', 'lake', 'boat'].includes(key));
  const text = (arrivedLate ? '我来时，他已经站在檐下。' : '檐下听雨。')
    + seen.map(key => fragments[key]).join('');
  return {
    id: rainId, kind, time: time + ' · 雨中', place: spot.name, buildingId: spot.id,
    title: spot.region + (seen.length ? ' · 孤山寺遇雨' : ' · 听雨'),
    text, seen, sourceId: seen.length ? 'HIS-001' : null,
    staging: spot.visibleWorlds.includes('W4') ? '今景亭廊取景。' : '北宋北岸歇雨亭为场景演绎。',
  };
}

export function readStored(storage, key, fallback) {
  try {
    return JSON.parse(storage?.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStored(storage, key, value) {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // The in-memory visit remains usable with storage disabled.
  }
}

export function createPersonalNotes(storage) {
  let items = [];
  function refresh() {
    const saved = readStored(storage, NOTES_KEY, items);
    if (Array.isArray(saved)) items = saved.filter(item => typeof item?.id === 'string');
  }
  const save = () => writeStored(storage, NOTES_KEY, items);
  return {
    list() {
      refresh();
      return items.map(item => resolveNote(item));
    },
    record(note, updateOnly = false) {
      refresh();
      const old = items.find(item => item.id === note.id);
      if (!old && updateOnly) return;
      const entry = { ...note, memo: old?.memo ?? '' };
      if (old) Object.assign(old, entry);
      else items.unshift(entry);
      save();
    },
    edit(id, memo) {
      refresh();
      const item = items.find(item => item.id === id);
      if (item) {
        item.memo = memo;
        save();
      }
    },
    remove(id) {
      refresh();
      items = items.filter(item => item.id !== id);
      save();
    },
  };
}
