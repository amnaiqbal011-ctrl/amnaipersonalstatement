import { createFileRoute } from '@tanstack/react-router'
import PSScorer from '../components/PSScorer'

export const Route = createFileRoute('/')({
  component: Home,
})

function Home() {
  return <PSScorer />
}
