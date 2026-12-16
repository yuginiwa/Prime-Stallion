import { redirect } from 'next/navigation';

type Props = { params: Promise<{ id: string }> };

export default async function QuantitySetIndexRedirect({ params }: Props) {
  const { id } = await params;
  redirect(`/quantities/${id}/takeoff`);
}
