'use client';

import React, { useState } from 'react';
import { PracticeQuestion } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronRight,
  BookOpen,
} from 'lucide-react';

interface QuestionCardProps {
  question: PracticeQuestion;
  questionNumber: number;
  totalQuestions: number;
  onNext?: () => void;
  isLast?: boolean;
}

export function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  onNext,
  isLast = false,
}: QuestionCardProps) {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

  const handleSelect = (index: number) => {
    if (isSubmitted) return;
    setSelectedOption(index);
  };

  const handleSubmit = () => {
    if (selectedOption === null) return;
    setIsSubmitted(true);
  };

  const handleNextQuestion = () => {
    setSelectedOption(null);
    setIsSubmitted(false);
    if (onNext) onNext();
  };

  const isCorrect = selectedOption === question.correctAnswer;

  const difficultyVariant = {
    Easy: 'success' as const,
    Medium: 'warning' as const,
    Hard: 'danger' as const,
  }[question.difficulty];

  return (
    <Card className="max-w-3xl mx-auto p-6 sm:p-8 space-y-6 border-line shadow-sm">
      {/* Question Header & Meta */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold px-2.5 py-1 rounded-control bg-indigo-50 text-indigo-700 border border-indigo-200/50">
            Question {questionNumber} of {totalQuestions}
          </span>
          <Badge variant={difficultyVariant}>{question.difficulty}</Badge>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
          <span className="font-medium text-ink-muted">
            {question.subjectName}
          </span>
          <span>•</span>
          <span>{question.topic}</span>
        </div>
      </div>

      {/* Question Statement */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-ink leading-relaxed">
          {question.question}
        </h3>

        {question.codeSnippet && (
          <pre className="p-4 rounded-card bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto border border-slate-800">
            <code>{question.codeSnippet}</code>
          </pre>
        )}
      </div>

      {/* Options List */}
      <div className="space-y-3">
        {question.options.map((option, index) => {
          const isSelected = selectedOption === index;
          const isTheCorrectOne = question.correctAnswer === index;

          let optionStyle =
            'border-line bg-surface text-ink hover:border-line-strong';

          if (isSelected && !isSubmitted) {
            optionStyle =
              'border-indigo-600 bg-indigo-50/50 text-indigo-900 shadow-xs ring-1 ring-indigo-600';
          } else if (isSubmitted) {
            if (isTheCorrectOne) {
              optionStyle =
                'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500';
            } else if (isSelected && !isTheCorrectOne) {
              optionStyle =
                'border-rose-500 bg-rose-50/80 text-rose-900 ring-1 ring-rose-500';
            } else {
              optionStyle = 'opacity-40 border-line';
            }
          }

          return (
            <button
              key={index}
              onClick={() => handleSelect(index)}
              disabled={isSubmitted}
              className={`w-full text-left p-4 rounded-card border transition-all flex items-start gap-3 cursor-pointer ${optionStyle}`}
            >
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                  isSelected && !isSubmitted
                    ? 'bg-indigo-600 text-white'
                    : isSubmitted && isTheCorrectOne
                    ? 'bg-emerald-600 text-white'
                    : isSubmitted && isSelected && !isTheCorrectOne
                    ? 'bg-rose-600 text-white'
                    : 'bg-surface-muted text-ink-muted'
                }`}
              >
                {String.fromCharCode(65 + index)}
              </div>

              <span className="flex-1 text-sm font-medium leading-relaxed">
                {option}
              </span>

              {isSubmitted && isTheCorrectOne && (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              )}
              {isSubmitted && isSelected && !isTheCorrectOne && (
                <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Explanation Box when submitted */}
      {isSubmitted && (
        <div
          className={`p-4 rounded-card border text-sm space-y-2 animate-fadeIn ${
            isCorrect
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-amber-50/70 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            {isCorrect ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Correct Answer!
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-amber-700">
                <HelpCircle className="h-4 w-4" /> Solution Breakdown
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            {question.explanation}
          </p>
          {question.yearReference && (
            <div className="text-[11px] text-slate-400 pt-1">
              Source reference: {question.yearReference}
            </div>
          )}
        </div>
      )}

      {/* Footer Action Buttons */}
      <div className="pt-2 flex items-center justify-between border-t border-line">
        <span className="text-xs text-slate-400">
          {selectedOption === null
            ? 'Select an option to check answer'
            : !isSubmitted
            ? 'Option selected. Submit to check.'
            : 'Review explanation above'}
        </span>

        {!isSubmitted ? (
          <Button
            variant="primary"
            onClick={handleSubmit}
            disabled={selectedOption === null}
          >
            Check Answer
          </Button>
        ) : (
          <Button variant="primary" onClick={handleNextQuestion}>
            {isLast ? 'Complete Practice' : 'Next Question'}
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        )}
      </div>
    </Card>
  );
}
