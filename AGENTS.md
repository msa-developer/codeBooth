# UI

- Use shadcn/ui components. Add missing components with the official shadcn CLI.
- If shadcn/ui has no exact match, compose the UI from shadcn/ui components. Ask the user first if composition cannot meet the requirement.
- Style with Tailwind CSS only. Do not use Chakra UI or add vanilla CSS files. Keep global styles and design tokens in `src/app/globals.css`.
