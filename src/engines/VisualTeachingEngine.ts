import { DiagramNode, ExplanationProcessStage, PresentationCard } from '../types';

export interface NormalizedVisualStage {
  id: string;
  stepNumber: number;
  title: string;
  role: string;
  detail: string;
  inputs?: string;
  outputs?: string;
  connectsTo: string[];
}

export class VisualTeachingEngine {
  /**
   * Builds a clean, ordered list of interactive stages either from a presentation's
   * top-level diagram or inline card processStages.
   */
  static resolveProcessStages(params: {
    diagram?: DiagramNode[];
    cards?: PresentationCard[];
  }): NormalizedVisualStage[] {
    if (params.diagram && params.diagram.length > 0) {
      return params.diagram.map((node, idx) => ({
        id: node.id,
        stepNumber: idx + 1,
        title: node.label,
        role: node.role || `Stage ${idx + 1}`,
        detail: node.detail || '',
        inputs: node.inputs,
        outputs: node.outputs,
        connectsTo:
          node.connectsTo && node.connectsTo.length > 0
            ? node.connectsTo
            : idx + 1 < params.diagram!.length
            ? [params.diagram![idx + 1].id]
            : [],
      }));
    }

    const processCard = params.cards?.find(
      (c) => c.processStages && c.processStages.length > 0
    );
    if (processCard?.processStages) {
      const stages: ExplanationProcessStage[] = processCard.processStages;
      return stages.map((st, idx) => ({
        id: st.id,
        stepNumber: st.stepNumber || idx + 1,
        title: st.title,
        role: st.role || `Step ${idx + 1}`,
        detail: st.detail,
        inputs: st.inputs,
        outputs: st.outputs,
        connectsTo:
          st.connectsTo && st.connectsTo.length > 0
            ? st.connectsTo
            : idx + 1 < stages.length
            ? [stages[idx + 1].id]
            : [],
      }));
    }

    return [];
  }

  static getEntranceDelayMs(index: number, reducedMotion: boolean): number {
    if (reducedMotion) return 0;
    return Math.min(index * 85, 420);
  }
}
