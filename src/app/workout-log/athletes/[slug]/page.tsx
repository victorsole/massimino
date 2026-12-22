import { AthleteProfile } from '@/components/periodization/athlete_profile';

type Props = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function AthleteProfilePage(props: Props) {
  const params = await props.params;
  return (
    <div className="container mx-auto px-4 py-8">
      <AthleteProfile slug={params.slug} />
    </div>
  );
}
