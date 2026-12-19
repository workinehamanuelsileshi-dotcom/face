import {
  AdaptiveCommandType,
  IntentClassificationResult,
  PresentationMode,
  ResearchPhase,
} from '../types';

export interface AdaptivePresentationResolution {
  targetMode: PresentationMode;
  shouldShowLaboratory: boolean;
  shouldRunResearchSequence: boolean;
  shouldReturnToCloseUp: boolean;
}

/**
 * Unifies adaptive companion vs. spatial laboratory mode decisions so every
 * conversation turn smoothly enters State A (Personal Close-Up) or State B
 * (Cinematic Research & Presenter Mode) based on intent and phase.
 */
export class AdaptivePresentationModeController {
  static resolve(params: {
    currentMode: PresentationMode;
    researchPhase: ResearchPhase;
    intent?: IntentClassificationResult;
    autoModeSwitch?: boolean;
    autoVisualExplain?: boolean;
  }): AdaptivePresentationResolution {
    const {
      currentMode,
      researchPhase,
      intent,
      autoModeSwitch = true,
      autoVisualExplain = true,
    } = params;

    if (intent) {
      const dismissCommands: AdaptiveCommandType[] = ['dismiss_presentation'];
      if (dismissCommands.includes(intent.commandType)) {
        return {
          targetMode: 'companion',
          shouldShowLaboratory: false,
          shouldRunResearchSequence: false,
          shouldReturnToCloseUp: true,
        };
      }

      const wantsIntelligence =
        intent.recommendedMode === 'intelligence' || intent.requiresRealWorldResearch;

      if (wantsIntelligence) {
        const allowAutoExpand =
          autoModeSwitch &&
          (autoVisualExplain ||
            intent.requiresRealWorldResearch ||
            intent.commandType === 'switch_view' ||
            intent.commandType === 'show_sources');

        if (allowAutoExpand || currentMode === 'intelligence') {
          return {
            targetMode: 'intelligence',
            shouldShowLaboratory: true,
            shouldRunResearchSequence: true,
            shouldReturnToCloseUp: false,
          };
        }

        return {
          targetMode: currentMode,
          shouldShowLaboratory: false,
          shouldRunResearchSequence: false,
          shouldReturnToCloseUp: false,
        };
      }

      if (intent.commandType === 'conversation' && currentMode === 'companion') {
        return {
          targetMode: 'companion',
          shouldShowLaboratory: false,
          shouldRunResearchSequence: false,
          shouldReturnToCloseUp: true,
        };
      }
    }

    const activeResearch =
      researchPhase === 'understanding' ||
      researchPhase === 'investigation' ||
      researchPhase === 'analysis' ||
      researchPhase === 'presentation';

    return {
      targetMode: currentMode === 'intelligence' || activeResearch ? 'intelligence' : 'companion',
      shouldShowLaboratory: currentMode === 'intelligence' || activeResearch,
      shouldRunResearchSequence: activeResearch,
      shouldReturnToCloseUp: currentMode === 'companion' && !activeResearch,
    };
  }
}
