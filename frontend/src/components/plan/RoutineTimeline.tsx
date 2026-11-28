"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { calmSectionTransition, CALM_EASE } from "../../lib/motion";
import { ShieldAlert } from "lucide-react";
import { PersonalizedActionPlan } from "../../types";
import { ImpactBadge } from "./ImpactBadge";
import { DailyScheduleList } from "./DailyScheduleList";
import { HomeTipsList } from "./HomeTipsList";
import { CleanerSwapsList } from "./CleanerSwapsList";
import { MethodologyView } from "./MethodologyView";

interface RoutineTimelineProps {
  plan: PersonalizedActionPlan;
}

export function RoutineTimeline({ plan }: RoutineTimelineProps) {
  const [showMethodology, setShowMethodology] = useState(false);

  return (
    <AnimatePresence mode="wait">
      {showMethodology ? (
        <MethodologyView
          key="methodology"
          impact={plan.direct_impact}
          onBack={() => setShowMethodology(false)}
        />
      ) : (
        <motion.section
          key="plan-overview"
          id="plan-section"
          {...calmSectionTransition}
          aria-labelledby="plan-heading"
          className="space-y-5"
        >
          {/* Concise Plan Header */}
          <h2
            id="plan-heading"
            className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            {plan.summary_headline}
          </h2>

          {/* Revamped Translucent Family Protection Notice (replaces opaque beige box) */}
          {plan.vulnerable_group_alerts && plan.vulnerable_group_alerts.length > 0 && (
            <div role="note" className="glass-card rounded-2xl px-4 py-3.5 flex items-start gap-3">
              <span className="p-1.5 rounded-lg bg-[#FEA32A]/15 text-[#9A3412] dark:text-[#FDB74F] shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="text-sm leading-relaxed text-[var(--text-primary)]">
                <span className="font-bold mr-1.5 text-[#9A3412] dark:text-[#FDB74F]">
                  Family Protection Note:
                </span>
                <span className="text-[var(--text-secondary)]">
                  {plan.vulnerable_group_alerts[0]}
                </span>
              </div>
            </div>
          )}

          {/* Row 1: Radial Exposure Ring (5 cols) + Today's Schedule (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: CALM_EASE }}
              className="lg:col-span-5"
            >
              <ImpactBadge
                impact={plan.direct_impact}
                onOpenMethodology={() => setShowMethodology(true)}
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05, ease: CALM_EASE }}
              className="lg:col-span-7"
            >
              <DailyScheduleList routines={plan.daily_routines} />
            </motion.div>
          </div>

          {/* Row 2: Interactive Home Tips (6 cols) + Cleaner Swaps (6 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1, ease: CALM_EASE }}
            >
              <HomeTipsList hacks={plan.indoor_hacks} />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15, ease: CALM_EASE }}
            >
              <CleanerSwapsList alternatives={plan.sustainable_alternatives} />
            </motion.div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
