// 비품(재고, 대여 비품) 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreEquipmentStore } from './equipmentFirestore';
import { createLocalEquipmentStore } from './equipmentLocal';
import type { EquipmentStore } from './equipmentModel';

export * from './equipmentModel';

const localStore = isFirebaseConfigured ? null : createLocalEquipmentStore();

export const equipmentStore: EquipmentStore = localStore ?? createFirestoreEquipmentStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalEquipment = localStore ? () => localStore.reset() : null;

// 고른 사진을 문서에 넣을 수 있는 크기로 줄여 data URL로 만든다.
// 긴 변을 줄이고 품질을 낮춰 가며 제한 안에 들어오는 첫 결과를 쓴다.
export async function shrinkPhoto(file: File, maxLength: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const side of [1000, 800, 600, 420]) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.8, 0.6]) {
        // WebP를 만들지 못하는 브라우저는 PNG를 돌려주므로 그때는 JPEG로 다시 만든다.
        const webp = canvas.toDataURL('image/webp', quality);
        const url = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
        if (url.length <= maxLength) return url;
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error('사진이 너무 큽니다. 다른 사진을 골라 주세요.');
}
