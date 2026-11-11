import { createFileRoute } from "@tanstack/react-router";
import { ProductionView } from "@/components/production/production-view";
export const Route = createFileRoute("/shift")({ component: ProductionView });
