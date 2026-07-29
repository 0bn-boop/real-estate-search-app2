/**
 * 開発用フィクスチャの生成スクリプト。
 *
 *   node scripts/generate-fixtures.mjs
 *
 * 生成物は fixtures/ にコミット済みなので、通常は再実行不要。
 * 等時線は「大阪駅を中心とした同心円」を近似したもので、実際の到達圏ではない。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import buffer from '@turf/buffer';
import { point } from '@turf/helpers';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(root, 'fixtures');
mkdirSync(fixturesDir, { recursive: true });

const ORIGIN = { lat: 34.7025, lng: 135.4959 };

/** 公共交通＋徒歩をざっくり近似した到達距離（km/分） */
const KM_PER_MIN = 0.45;
const BANDS = [10, 20, 30, 45, 60];

const isochrone = {
  type: 'FeatureCollection',
  // 再センタリングの基準として原点を残しておく
  origin: ORIGIN,
  features: BANDS.map((minutes) => {
    const circle = buffer(point([ORIGIN.lng, ORIGIN.lat]), minutes * KM_PER_MIN, {
      units: 'kilometers',
      steps: 32,
    });
    return {
      type: 'Feature',
      properties: { minutes },
      geometry: roundGeometry(circle.geometry, 5),
    };
  }),
};

writeFileSync(join(fixturesDir, 'isochrone_sample.geojson'), JSON.stringify(isochrone) + '\n');

/** 地価公示ポイントのサンプル（FR-5）。大阪駅周辺に擬似的な格子で配置する */
const pricePoints = [];
let seed = 42;
const rand = () => {
  // 決定的な擬似乱数（再生成しても差分が出ないように）
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

for (let i = 0; i < 120; i++) {
  const dLat = (rand() - 0.5) * 0.22;
  const dLng = (rand() - 0.5) * 0.3;
  const lat = round(ORIGIN.lat + dLat, 5);
  const lng = round(ORIGIN.lng + dLng, 5);
  // 中心に近いほど高価格になるよう距離で減衰させる
  const dist = Math.hypot(dLat, dLng);
  const base = 1_400_000 * Math.exp(-dist * 22);
  const pricePerSqm = Math.max(35_000, Math.round((base * (0.7 + rand() * 0.6)) / 1000) * 1000);
  pricePoints.push({
    type: 'Feature',
    properties: {
      id: `sample-${i}`,
      pricePerSqm,
      address: `大阪府サンプル市サンプル町${i + 1}丁目`,
      year: 2026,
    },
    geometry: { type: 'Point', coordinates: [lng, lat] },
  });
}

writeFileSync(
  join(fixturesDir, 'price_points_sample.geojson'),
  JSON.stringify({ type: 'FeatureCollection', features: pricePoints }) + '\n'
);

console.log('fixtures written');

function round(v, digits) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function roundGeometry(geometry, digits) {
  const walk = (node) =>
    typeof node[0] === 'number' ? node.map((v) => round(v, digits)) : node.map(walk);
  return { type: geometry.type, coordinates: walk(geometry.coordinates) };
}
