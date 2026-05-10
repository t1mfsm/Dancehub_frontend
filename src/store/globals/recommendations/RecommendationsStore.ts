import { action, makeObservable, observable } from 'mobx';

import { ENDPOINTS } from 'config/api';
import { normalizeRecommendation, type RecommendationClient, type RecommendationServer } from 'entities/recommendation';
import type { ErrorResponse } from 'store/globals/api/types';
import type { IRootStore } from 'store/globals/root/declaration';
import type { IApiRequest } from 'store/models/ApiRequest/declaration';

import { IRecommendationsStore } from './declaration';

export class RecommendationsStore implements IRecommendationsStore {
  private readonly _requests: {
    list: IApiRequest<RecommendationServer[]>;
  };

  items: RecommendationClient[] = [];
  isLoading = false;

  constructor(readonly rootStore: IRootStore) {
    this._requests = {
      list: this.rootStore.apiStore.createExtendedRequest<RecommendationServer[], ErrorResponse>({
        ...ENDPOINTS.recommendations.list,
        showExpectedError: false,
        showUnexpectedError: false,
      }),
    };

    makeObservable(this, {
      items: observable.ref,
      isLoading: observable,
      init: action.bound,
      load: action.bound,
      clear: action.bound,
    });
  }

  init = async (): Promise<boolean> => {
    await this.load();
    return true;
  };

  clear = (): void => {
    this.items = [];
  };

  load = async (): Promise<void> => {
    if (!this.rootStore.userStore.user) {
      this.items = [];
      return;
    }

    this.isLoading = true;
    const response = await this._requests.list.call();
    this.isLoading = false;

    if (response.isError || !Array.isArray(response.data)) {
      this.items = [];
      return;
    }

    this.items = response.data.map(normalizeRecommendation);
  };

  destroy = (): void => {
    this._requests.list.cancel();
  };
}

