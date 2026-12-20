# STICKVERSE

A browser-based stick-figure world with independent characters and a modular cognitive architecture.

## Run it
Enable GitHub Pages in Settings → Pages → Deploy from a branch → main → /(root). Then open the Pages URL. This project uses native browser JavaScript modules and has no build step or external package dependency.

## The character brain
Each character owns an independent brain:
- Perception: senses nearby characters and points of interest.
- Memory: records discoveries, encounters, and completed goals.
- Personality and drives: stable traits shape what each character values.
- Emotions: curiosity, belonging, confidence, joy, and frustration influence decisions.
- Goal selection: compares possible goals instead of following one fixed script.
- Planning: turns goals into movement and interaction phases.
- Relationships: tracks familiarity, trust, affinity, and rivalry.
- Learning: adjusts future goal preferences using outcomes.

This is a local, inspectable cognitive simulation. It does not claim to be conscious or understand the world like a human. Its decisions are visible and testable. No paid AI API is required.

## Controls
- Click a character to select it.
- Click an empty place in the stage to give the selected character a temporary movement instruction.
- Use Pause / Resume to stop or continue the simulation.

## Structure
- src/brain — cognitive systems
- src/core — world state
- src/entities — autonomous characters
- src/render — canvas renderer
- src/input — mouse interaction
- src/data — character personalities

## Next milestones
1. Improve locomotion and expressive animation.
2. Expand memory recall and social reasoning.
3. Add richer objects, activities, and long-term goals.
4. Consider optional language-model reasoning only if a safe, affordable integration is later wanted.
