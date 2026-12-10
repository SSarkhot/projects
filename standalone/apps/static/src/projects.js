import content from './content.json';

const screenshots = import.meta.glob('./work/*.webp', { eager: true, query: '?url', import: 'default' });

export const projects = content.projects.map(project => ({
  ...project,
  image: screenshots[`./work/${project.id}-1280.webp`],
  imageSmall: screenshots[`./work/${project.id}-720.webp`],
}));
