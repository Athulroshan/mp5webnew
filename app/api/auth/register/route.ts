/**
 * POST /api/auth/register
 * Public registration is disabled; visitors can explore the website signed out,
 * and login is reserved for Admin and Inspector accounts.
 */
export async function POST() {
  return Response.json(
    {
      success: false,
      message:
        "Public registration is disabled. Visitors can explore the website freely without an account; login is reserved for Admin and Inspector roles.",
    },
    { status: 403 }
  );
}
