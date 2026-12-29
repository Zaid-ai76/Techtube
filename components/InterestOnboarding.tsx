"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Sparkles, X } from "lucide-react";
import { TOPIC_OPTIONS, type TopicId } from "@/lib/recommendations";

export function InterestOnboarding({
  selected,
  onToggle,
  onComplete,
  onSkip,
}: {
  selected: Set<TopicId>;
  onToggle: (topic: TopicId) => void;
  onComplete: () => void;
  onSkip: () => void;
}) {
  return (
    <AnimatePresence>
      <motion.div
        className="sheet-backdrop onboarding-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onSkip}
      >
        <motion.section
          className="onboarding-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(_, info) => { if (info.offset.y > 110) onSkip(); }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="modal-grabber" aria-hidden="true" />
          <div className="auth-sheet-heading">
            <div className="onboarding-icon"><Sparkles size={20} /></div>
            <button className="icon-action close-action" onClick={onSkip} aria-label="Skip personalization">
              <X size={20} />
            </button>
          </div>
          <span className="modal-eyebrow">A QUICK PERSONAL TOUCH</span>
          <h2 id="onboarding-title">What are you into?</h2>
          <p>Pick a few topics. We’ll bring more matching stories and shots to the top of your feed.</p>
          <div className="topic-picks">
            {TOPIC_OPTIONS.map((topic) => {
              const active = selected.has(topic.id);
              return (
                <button key={topic.id} aria-pressed={active} onClick={() => onToggle(topic.id)}>
                  {active && <Check size={15} />}
                  {topic.label}
                </button>
              );
            })}
          </div>
          <button className="auth-primary-button" onClick={onComplete}>
            Personalize my feed <ArrowRight size={17} />
          </button>
          <button className="onboarding-skip" onClick={onSkip}>Maybe later</button>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}
