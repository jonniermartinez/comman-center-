"use client"

import { Pencil, Plus } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ComboCda } from "@/lib/cda"
import { archivarComboCda, guardarComboCda } from "@/lib/data/cda-actions"

/**
 * Crea o corrige un combo: un nombre y los servicios que lo componen.
 * El valor de venta de cada sede se fija en la tabla de precios.
 */
export function ComboDialog({
  companyId,
  servicios,
  combo,
}: {
  companyId: string
  servicios: { id: string; name: string }[]
  combo?: ComboCda
}) {
  const [open, setOpen] = useState(false)
  const [nombre, setNombre] = useState(combo?.name ?? "")
  const [elegidos, setElegidos] = useState<string[]>(combo?.servicios.map((s) => s.id) ?? [])
  const [pendiente, startTransition] = useTransition()
  const valido = nombre.trim().length >= 3 && elegidos.length >= 2

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {combo ? (
          <Button variant="ghost" size="icon" className="size-8">
            <Pencil className="size-4" />
            <span className="sr-only">Editar {combo.name}</span>
          </Button>
        ) : (
          <Button variant="outline">
            <Plus className="size-4" />
            Nuevo combo
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{combo ? "Editar combo" : "Nuevo combo"}</DialogTitle>
          <DialogDescription>
            Un combo junta dos o más servicios en una sola venta. Su valor se fija por sede en la
            tabla de precios.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="combo-nombre">Nombre</Label>
            <Input
              id="combo-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Combo SOAT + técnico-mecánica carro"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Servicios que lo componen</legend>
            {servicios.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <Checkbox
                  id={`combo-${s.id}`}
                  checked={elegidos.includes(s.id)}
                  onCheckedChange={(v) =>
                    setElegidos(v === true ? [...elegidos, s.id] : elegidos.filter((x) => x !== s.id))
                  }
                />
                <Label htmlFor={`combo-${s.id}`} className="font-normal">
                  {s.name}
                </Label>
              </div>
            ))}
          </fieldset>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {combo ? (
            <Button
              variant="outline"
              disabled={pendiente}
              onClick={() =>
                startTransition(async () => {
                  const r = await archivarComboCda(combo.id, !combo.active)
                  if (!r.ok) return void toast.error(r.error ?? "No se pudo actualizar el combo.")
                  toast.success(combo.active ? "Combo archivado" : "Combo restaurado")
                  setOpen(false)
                })
              }
            >
              {combo.active ? "Archivar" : "Restaurar"}
            </Button>
          ) : (
            <span />
          )}
          <Button
            disabled={!valido || pendiente}
            onClick={() =>
              startTransition(async () => {
                const r = await guardarComboCda({
                  id: combo?.id,
                  company_id: companyId,
                  name: nombre,
                  servicios: elegidos,
                })
                if (!r.ok) return void toast.error(r.error ?? "No se pudo guardar el combo.")
                toast.success(combo ? "Combo actualizado" : "Combo creado")
                setOpen(false)
              })
            }
          >
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
