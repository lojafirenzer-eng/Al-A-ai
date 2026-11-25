export const DASHBOARD_MEDIA = {
  storeBeauty: '/assets/aistudio/632a4ab915828b218b87abee804126fa_532ee151.jpg',
  storeRoutine: '/assets/aistudio/e1a8bc3f2e5a737016ab25fa8f0bd951_7e91e316.jpg',
  storeStudio: '/assets/aistudio/ade1bd2201b582c46209a4d85a9d75ef_44a7c873.jpg',
  storeCommunity: '/assets/aistudio/f507bd73015cf40271fa317c190352c8_fd6a7e62.jpg',
  productSerum: '/assets/aistudio/774b4a5e79ca9a86bcfeab6587d9189d_517e5341.jpg',
  productBbCream: '/assets/aistudio/a0eae290518b910eacf4f055fdcca05f_8519f9da.jpg',
  productBodySplash: '/assets/aistudio/ddf9fb3b6baa1e4bef05692ade4f9cbe_12875780.jpg',
  productSkincare: '/assets/aistudio/21a906647508657fc2e5c8baf6b7edd0_029b0af5.jpg',
  creatorUgc: '/assets/aistudio/73582dd1e0c14e84818838b1b6de3223_ff4a0b48.jpg',
} as const;

export const DASHBOARD_STORE_BANNERS_BY_CATEGORY: Record<string, string> = {
  'Beleza & Skincare': DASHBOARD_MEDIA.storeBeauty,
  'Casa & Cozinha': DASHBOARD_MEDIA.storeRoutine,
  'Fitness & Hidratação': DASHBOARD_MEDIA.storeStudio,
  'Tech & Áudio': DASHBOARD_MEDIA.storeCommunity,
};

export const DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY: Record<string, string> = {
  'Beleza & Skincare': DASHBOARD_MEDIA.productSerum,
  'Casa & Cozinha': DASHBOARD_MEDIA.productSkincare,
  'Fitness & Hidratação': DASHBOARD_MEDIA.productBodySplash,
  'Tech & Áudio': DASHBOARD_MEDIA.productBbCream,
};

const LEGACY_TOKEN_TO_REAL_MEDIA: Array<[string, string]> = [
  // v1 legacy tokens
  ['store_beauty_showcase_17954', DASHBOARD_MEDIA.storeBeauty],
  ['store_home_showcase_17954', DASHBOARD_MEDIA.storeRoutine],
  ['store_fitness_showcase_17954', DASHBOARD_MEDIA.storeStudio],
  ['store_tech_showcase_17954', DASHBOARD_MEDIA.storeCommunity],
  ['product_skincare_serum_17954', DASHBOARD_MEDIA.productSerum],
  ['product_audio_earbuds_17954', DASHBOARD_MEDIA.productBbCream],
  ['product_fitness_bottle_17954', DASHBOARD_MEDIA.productBodySplash],
  ['product_thermos_bottle_17954', DASHBOARD_MEDIA.productBodySplash],
  ['product_thermal_bottle_17954', DASHBOARD_MEDIA.productBodySplash],
  ['product_kitchen_blender_17954', DASHBOARD_MEDIA.productSkincare],
  ['product_mini_blender_17954', DASHBOARD_MEDIA.productSkincare],
  ['creator_avatar_lead_17954', DASHBOARD_MEDIA.creatorUgc],
  // v2 AI-generated tokens (with or without timestamp suffix)
  ['ugc_bag_bodybutter_17956', DASHBOARD_MEDIA.storeBeauty],
  ['brand_skincare_kit_17956', DASHBOARD_MEDIA.storeRoutine],
  ['brand_studio_serums_17956', DASHBOARD_MEDIA.storeStudio],
  ['editorial_trio_creators_17956', DASHBOARD_MEDIA.storeCommunity],
  ['creator_golden_serum_17956', DASHBOARD_MEDIA.productSerum],
  ['ugc_bag_bbcream_17956', DASHBOARD_MEDIA.productBbCream],
  ['creator_bodysplash_ugc_17956', DASHBOARD_MEDIA.productBodySplash],
  ['creator_morning_routine_17956', DASHBOARD_MEDIA.productSkincare],
  ['creator_home_ugc_17956', DASHBOARD_MEDIA.creatorUgc],
];

export function resolveDashboardMediaUrl(
  raw: string | undefined | null,
  fallback: string = DASHBOARD_MEDIA.storeBeauty
): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  for (const [token, realPath] of LEGACY_TOKEN_TO_REAL_MEDIA) {
    if (trimmed.includes(token)) {
      return realPath;
    }
  }

  if (trimmed.startsWith('/assets/aistudio/')) {
    return trimmed;
  }

  if (trimmed.startsWith('/src/assets/images/')) {
    return fallback;
  }

  return trimmed;
}

export function getDashboardImageObjectPosition(url?: string | null): string {
  if (!url) return 'object-center';
  if (url.includes('f507bd73015cf40271fa317c190352c8_fd6a7e62')) {
    return 'object-[50%_18%]';
  }
  if (url.includes('774b4a5e79ca9a86bcfeab6587d9189d_517e5341')) {
    return 'object-[50%_25%]';
  }
  if (
    url.includes('ade1bd2201b582c46209a4d85a9d75ef_44a7c873') ||
    url.includes('ddf9fb3b6baa1e4bef05692ade4f9cbe_12875780') ||
    url.includes('21a906647508657fc2e5c8baf6b7edd0_029b0af5') ||
    url.includes('73582dd1e0c14e84818838b1b6de3223_ff4a0b48')
  ) {
    return 'object-[50%_20%]';
  }
  return 'object-center';
}
