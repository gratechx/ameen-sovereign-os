
export interface Message {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: Date;
  layerActive?: 'Reptilian' | 'Limbic' | 'Neocortex';
}

export enum SystemState {
  IDLE = 'IDLE',
  PROCESSING = 'PROCESSING',
  EMERGENCY = 'EMERGENCY',
  ANALYZING = 'ANALYZING'
}

export type IdleSubState = 'CONSOLIDATING' | 'PRUNING' | 'DREAMING' | 'SLEEPING';

export interface BrainActivity {
  reptilian: number;
  limbic: number;
  neocortex: number;
}
