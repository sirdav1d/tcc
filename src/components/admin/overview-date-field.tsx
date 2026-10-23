"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "react-day-picker/locale";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function OverviewDateField({ name, label, defaultValue }: {
  name: "from" | "to";
  label: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;

  return (
    <Field>
      <FieldLabel htmlFor={`overview-${name}`}>{label}</FieldLabel>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={`overview-${name}`} type="button" variant="outline" className="w-full justify-between">
            {selected ? format(selected, "dd/MM/yyyy") : "Selecionar data"}
            <CalendarDays data-icon="inline-end" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0" aria-label={`Calendário: ${label}`}>
          <Calendar
            autoFocus
            mode="single"
            required={name === "to"}
            selected={selected}
            defaultMonth={selected}
            captionLayout="dropdown"
            locale={ptBR}
            labels={{ labelMonthDropdown: () => "Mês", labelYearDropdown: () => "Ano" }}
            className="[--cell-size:--spacing(9)]"
            onSelect={(date: Date | undefined) => {
              setValue(date ? format(date, "yyyy-MM-dd") : "");
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}
