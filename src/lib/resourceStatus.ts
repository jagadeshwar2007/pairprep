import type { ResourceItem } from '@/types';

/**
 * What the interface may truthfully say about a resource.
 *
 * - `demo`: placeholder entry with no real file. Never presented as reviewed, whatever its flags say.
 * - `verified`: a real resource that a reviewer has marked verified AND whose subject match is not in doubt.
 * - `unreviewed`: everything else.
 *
 * "Verified" can only come from the data; nothing in the UI invents it.
 */
export type ResourceStatusKind = 'demo' | 'verified' | 'unreviewed';

export interface ResourceStatus {
  kind: ResourceStatusKind;
  label: string;
  /** One sentence for tooltips and detail views. */
  description: string;
}

export function getResourceStatus(resource: Pick<ResourceItem, 'isDemo' | 'verified' | 'subjectMapping'>): ResourceStatus {
  if (resource.isDemo) {
    return {
      kind: 'demo',
      label: 'Demo',
      description: 'Placeholder entry. No real document is attached and nobody has reviewed it.',
    };
  }
  const mapping = resource.subjectMapping?.status;
  if (resource.verified && mapping !== 'unresolved') {
    return { kind: 'verified', label: 'Verified', description: 'Reviewed and approved for publication.' };
  }
  return {
    kind: 'unreviewed',
    label: 'Not yet reviewed',
    description:
      mapping === 'unresolved'
        ? 'Not reviewed, and the subject it belongs to is undecided.'
        : 'Not reviewed yet. Check it against your syllabus before relying on it.',
  };
}

export interface SubjectMatchStatus {
  confirmed: boolean;
  label: string;
}

/** Whether the resource-to-subject relationship has been confirmed by a person. */
export function getSubjectMatchStatus(resource: Pick<ResourceItem, 'subjectMapping'>): SubjectMatchStatus {
  switch (resource.subjectMapping?.status) {
    case 'verified':
      return { confirmed: true, label: 'Subject match confirmed' };
    case 'unresolved':
      return { confirmed: false, label: 'Subject match undecided' };
    default:
      return { confirmed: false, label: 'Subject match not confirmed' };
  }
}
