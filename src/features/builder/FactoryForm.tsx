import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { limits, type Blueprint } from '@/templates/custom'
import { NumberField } from './NumberField'
import type { Change } from './useDrawing'

interface FactoryFormProps {
  blueprint: Blueprint
  change: Change
}

/** What belongs to the whole factory: its name and products. */
export function FactoryForm({ blueprint, change }: FactoryFormProps) {
  const { t } = useTranslation()
  const { name, products } = blueprint
  const setProduct = (index: number, changes: Partial<Blueprint['products'][number]>) =>
    change(
      (now) => ({
        ...now,
        products: now.products.map((product, other) =>
          other === index ? { ...product, ...changes } : product,
        ),
      }),
      `product ${index} ${Object.keys(changes).join()}`,
    )

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t('builder.form.factory')}</h2>
        <p className="text-muted-foreground">{t('builder.form.selectHint')}</p>
      </div>
      <Field label={t('builder.form.name')}>
        <Input
          value={name}
          maxLength={limits.nameLength}
          onChange={({ target }) => change((now) => ({ ...now, name: target.value }), 'name')}
        />
      </Field>
      <div className="flex flex-col gap-3 border-t pt-3">
        <h3 className="font-semibold">{t('builder.form.products')}</h3>
        {products.map((product, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Field label={t('builder.form.productName', { number: index + 1 })}>
              <Input
                value={product.name}
                maxLength={limits.nameLength}
                onChange={({ target }) => setProduct(index, { name: target.value })}
              />
            </Field>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <NumberField
                  key={products.length}
                  label={t('builder.form.margin')}
                  value={product.margin}
                  limits={limits.margin}
                  onChange={(margin) => setProduct(index, { margin })}
                />
              </div>
              {products.length > 1 && (
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('builder.form.removeProduct', { number: index + 1 })}
                  onClick={() =>
                    change((now) => ({
                      ...now,
                      products: now.products.filter((_, other) => other !== index),
                    }))
                  }
                >
                  <Trash2Icon aria-hidden />
                </Button>
              )}
            </div>
          </div>
        ))}
        {products.length < limits.products && (
          <Button
            variant="outline"
            className="self-start"
            onClick={() =>
              change((now) => ({
                ...now,
                products: [
                  ...now.products,
                  {
                    name: `${t('builder.newProduct')} ${now.products.length + 1}`,
                    margin: now.products[0]?.margin ?? 1000,
                  },
                ],
              }))
            }
          >
            <PlusIcon aria-hidden />
            {t('builder.form.addProduct')}
          </Button>
        )}
      </div>
    </div>
  )
}
