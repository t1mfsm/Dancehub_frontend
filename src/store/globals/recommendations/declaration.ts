import type { RecommendationClient } from 'entities/recommendation';
import { IGlobalStore } from 'store/interfaces';

export interface IRecommendationsStore extends IGlobalStore {
  items: RecommendationClient[];
  isLoading: boolean;
  load: () => Promise<void>;
  clear: () => void;
}

