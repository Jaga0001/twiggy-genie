import { SignInScreen } from "../../components/account-page";

export default async function SignIn({ searchParams }: {
  searchParams: Promise<{ profile?: string; expired?: string }>;
}) {
  const query = await searchParams;
  return <SignInScreen profileNext={query.profile === "1"} expired={query.expired === "1"} />;
}
