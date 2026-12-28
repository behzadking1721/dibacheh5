import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { searchScore } from './bookLogic';
import type { Book } from '../types';

type SearchField = { field: string; text: string; weight: number };
type FixtureCase = {
  name: string;
  query: string;
  expectedScore: number;
  fields: SearchField[];
};

const parityFixtures = JSON.parse(
  readFileSync('supabase/prototypes/persian-search/fixtures.json', 'utf8'),
) as { version: number; cases: FixtureCase[] };

const toBook = (fields: SearchField[]): Book => {
  const values = (name: string) => fields.filter((field) => field.field === name).map((field) => field.text);
  const first = (name: string) => values(name)[0] || '';
  const chapterTitles = values('chapterTitle');
  const chapterContents = values('chapterContent');
  const chapterCount = Math.max(chapterTitles.length, chapterContents.length);
  return {
    id: 1,
    title: first('title'),
    author: first('author'),
    category: first('category'),
    tags: values('tags'),
    summary: first('summary'),
    originalTitle: first('originalTitle'),
    mainIdea: first('mainIdea'),
    suitableFor: first('suitableFor'),
    keyPoints: values('keyPoints'),
    practicalActions: values('practicalActions'),
    chapters: Array.from({ length: chapterCount }, (_, index) => ({
      id: index + 1,
      title: chapterTitles[index] || '',
      content: chapterContents[index] || '',
    })),
  } as unknown as Book;
};

describe('shared TypeScript/PostgreSQL search scoring parity fixtures', () => {
  test('fixture file has a supported version and cases', () => {
    expect(parityFixtures.version).toBe(1);
    expect(parityFixtures.cases.length).toBeGreaterThan(0);
  });

  for (const fixture of parityFixtures.cases) {
    test(fixture.name, () => {
      expect(searchScore(toBook(fixture.fields), fixture.query)).toBeCloseTo(
        fixture.expectedScore,
        6,
      );
    });
  }
});
