/** Example dealers (made up) until brands send their real dealer lists. */
export interface Dealer {
  id: string;
  brandId: string;
  name: string;
  province: string;
  district: string;
}

export const dealers: Dealer[] = [
  { id: 'd1', brandId: 'a', name: 'ร้านตัวอย่าง 1', province: 'กรุงเทพมหานคร', district: 'บางกะปิ' },
  { id: 'd2', brandId: 'a', name: 'ร้านตัวอย่าง 2', province: 'นนทบุรี', district: 'เมืองนนทบุรี' },
  { id: 'd3', brandId: 'b', name: 'ร้านตัวอย่าง 3', province: 'กรุงเทพมหานคร', district: 'ลาดพร้าว' },
  { id: 'd4', brandId: 'b', name: 'ร้านตัวอย่าง 4', province: 'เชียงใหม่', district: 'เมืองเชียงใหม่' },
  { id: 'd5', brandId: 'c', name: 'ร้านตัวอย่าง 5', province: 'นนทบุรี', district: 'ปากเกร็ด' },
  { id: 'd6', brandId: 'c', name: 'ร้านตัวอย่าง 6', province: 'เชียงใหม่', district: 'สันทราย' },
];
