import { describe, expect, it } from 'vitest';
import { DEMO_RESOURCES } from '@/data/resourcesData';
import { getResourceStatus, getSubjectMatchStatus } from '@/lib/resourceStatus';

describe('getResourceStatus', () => {
  it('never reports a demo resource as verified, even if its flag says so', () => {
    expect(getResourceStatus({ isDemo: true, verified: true, subjectMapping: { status: 'verified' } }).kind).toBe('demo');
  });

  it('reports verified only for a real, verified resource with a settled subject match', () => {
    expect(getResourceStatus({ isDemo: false, verified: true }).kind).toBe('verified');
    expect(getResourceStatus({ isDemo: false, verified: true, subjectMapping: { status: 'verified' } }).kind).toBe('verified');
    expect(getResourceStatus({ isDemo: false, verified: true, subjectMapping: { status: 'unverified' } }).kind).toBe('verified');
  });

  it('does not report verified when the subject match is undecided', () => {
    const s = getResourceStatus({ isDemo: false, verified: true, subjectMapping: { status: 'unresolved' } });
    expect(s.kind).toBe('unreviewed');
    expect(s.description).toMatch(/undecided/);
  });

  it('reports an unreviewed real resource honestly', () => {
    expect(getResourceStatus({ isDemo: false, verified: false }).kind).toBe('unreviewed');
    expect(getResourceStatus({ verified: false }).kind).toBe('unreviewed');
  });

  it('every current resource is a demo and none shows as verified', () => {
    DEMO_RESOURCES.forEach((r) => expect(getResourceStatus(r).kind, r.id).toBe('demo'));
  });
});

describe('getSubjectMatchStatus', () => {
  it('only confirms a match the data marks verified', () => {
    expect(getSubjectMatchStatus({ subjectMapping: { status: 'verified' } }).confirmed).toBe(true);
    expect(getSubjectMatchStatus({ subjectMapping: { status: 'unverified' } }).confirmed).toBe(false);
    expect(getSubjectMatchStatus({ subjectMapping: { status: 'unresolved' } }).confirmed).toBe(false);
    expect(getSubjectMatchStatus({}).confirmed).toBe(false);
  });

  it('no current resource has a confirmed subject match', () => {
    DEMO_RESOURCES.forEach((r) => expect(getSubjectMatchStatus(r).confirmed, r.id).toBe(false));
  });
});
